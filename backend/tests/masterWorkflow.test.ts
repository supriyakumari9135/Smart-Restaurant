import crypto from 'crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { AuditLog } from '../src/models/auditLog.model';
import { Bill } from '../src/models/bill.model';
import { Payment } from '../src/models/payment.model';
import { Subscription } from '../src/models/subscription.model';
import { SubscriptionPayment } from '../src/models/subscriptionPayment.model';
import { SubscriptionPlan } from '../src/models/subscriptionPlan.model';
import { User } from '../src/models/user.model';
import { emailService } from '../src/services/email.service';
import { menuCacheService } from '../src/services/menuCache.service';
import { paymentProviderService } from '../src/services/paymentProvider.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Master Operational Workflows: KDS, Floor Service, Billing, Payments, Analytics & SaaS Plans', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    menuCacheService.clearAll();
    await clearTestDatabase();
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  async function createVerifiedSuperAdmin(email = 'superadmin@platform.local') {
    const user = await User.create({
      name: 'Platform Admin',
      email,
      normalizedEmail: email.toLowerCase(),
      passwordHash: '$2b$10$7EqJtq98hPqEX7fNZaFWoOQ5f7fNZaFWoOQ5f7fNZaFWoOQ5f7fN', // unused directly
      role: 'SUPER_ADMIN',
      isSuperAdmin: true,
      emailVerified: true,
      accountStatus: 'ACTIVE',
    });

    // Register normally? Better: set real hashed password so /auth/login works cleanly
    const { hashPassword } = await import('../src/utils/password');
    user.passwordHash = await hashPassword('SuperAdminPass123!');
    await user.save();

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'SuperAdminPass123!' });
    expect(loginRes.status).toBe(200);
    return loginRes.body.data.accessToken as string;
  }

  async function onboardOwnerWithMenuAndTable(email: string, name: string) {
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
          street: '22 Park Street',
          city: 'Kolkata',
          state: 'WB',
          postalCode: '700016',
          country: 'India',
        },
      });

    const ownerToken = onboardRes.body.data.accessToken as string;
    const restaurantId = onboardRes.body.data.restaurant._id as string;
    const slug = onboardRes.body.data.restaurant.slug as string;

    const sectionRes = await request(app)
      .post('/api/v1/dining-sections')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Main Hall', floor: 'Ground Floor', color: '#2563EB' });
    const sectionId = sectionRes.body.data.id as string;

    const tableRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tableNumber: 'T-01', capacity: 4, floor: 'Ground Floor', sectionId });
    const tableId = tableRes.body.data.table.id as string;

    const qrListRes = await request(app)
      .get('/api/v1/tables/qr/list')
      .set('Authorization', `Bearer ${ownerToken}`);
    const qrToken = decodeURIComponent(
      String(qrListRes.body.data.items[0].qrUrl).split('/qr/')[1] ?? ''
    );

    const catRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Mains', displayOrder: 1, isActive: true, isPublished: true });
    const categoryId = catRes.body.data.id as string;

    const itemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        categoryId,
        name: 'Truffle Margherita Pizza',
        price: 500,
        dietaryType: 'VEG',
        itemType: 'FOOD',
        isAvailable: true,
        isPublished: true,
      });
    const itemId = itemRes.body.data.id as string;

    // Configure tax & service charge
    await request(app)
      .put('/api/v1/restaurants/settings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        general: {
          currency: 'INR',
          timezone: 'Asia/Kolkata',
          language: 'en',
          defaultCountry: 'India',
        },
        billing: { taxRatePercent: 5, serviceChargePercent: 10 },
      })
      .expect(200);

    return { ownerToken, restaurantId, slug, sectionId, tableId, qrToken, categoryId, itemId };
  }

  async function inviteAndAcceptStaff(
    ownerToken: string,
    email: string,
    name: string,
    role: 'WAITER' | 'KITCHEN' | 'MANAGER'
  ) {
    const inviteRes = await request(app)
      .post('/api/v1/staff/invitations')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email, staffName: name, role });
    expect(inviteRes.status).toBe(201);

    const inviteToken = extractTokenFromPreviewUrl(
      emailService.getRecentDevPreviews()[0]?.actionUrl
    );
    const acceptRes = await request(app).post('/api/v1/staff/invitations/accept').send({
      token: inviteToken,
      name,
      password: 'StaffPassword123!',
      confirmPassword: 'StaffPassword123!',
    });
    expect(acceptRes.status).toBe(200);
    return {
      token: acceptRes.body.data.accessToken as string,
      userId: acceptRes.body.data.user.id as string,
    };
  }

  it('runs end-to-end KDS, service requests, Wi-Fi, safe session closure, cash settlement, reviews & analytics', async () => {
    const restA = await onboardOwnerWithMenuAndTable('owner-e2e@bistro.com', 'Bistro Aura');
    const restB = await onboardOwnerWithMenuAndTable('owner-b@other.com', 'Other Bistro');

    const chef = await inviteAndAcceptStaff(
      restA.ownerToken,
      'chef@bistro.com',
      'Chef Arjun',
      'KITCHEN'
    );
    const waiter = await inviteAndAcceptStaff(
      restA.ownerToken,
      'waiter@bistro.com',
      'Waiter Maya',
      'WAITER'
    );

    // Owner configures Guest Wi-Fi -> customer resolves encrypted credentials via QR
    const wifiPut = await request(app)
      .put('/api/v1/wifi')
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({
        networkName: 'Aura_Guest_5G',
        password: 'DineWithUs2026',
        instructions: '2 hours free Wi-Fi',
        isEnabled: true,
      });
    expect(wifiPut.status).toBe(200);

    const pubWifi = await request(app).get(
      `/api/v1/public/restaurants/${restA.slug}/qr/${restA.qrToken}/wifi`
    );
    expect(pubWifi.status).toBe(200);
    expect(pubWifi.body.data.networkName).toBe('Aura_Guest_5G');
    expect(pubWifi.body.data.password).toBe('DineWithUs2026');

    // Assign floor section & table to waiter
    const teamRes = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${restA.ownerToken}`);
    const waiterMember = teamRes.body.data.find(
      (m: { email: string }) => m.email === 'waiter@bistro.com'
    );
    const assignRes = await request(app)
      .patch(`/api/v1/staff/${waiterMember.id}/assignments`)
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ assignedSectionIds: [restA.sectionId], assignedTableIds: [restA.tableId] });
    expect(assignRes.status).toBe(200);

    // Open table session & place customer QR order (subtotal = 1000, tax 5% = 50, service 10% = 100, total = 1150)
    const openSessionRes = await request(app)
      .post(`/api/v1/tables/${restA.tableId}/sessions/open`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .send({ guestCount: 2, guestName: 'Priya' });
    expect(openSessionRes.status).toBe(201);
    const sessionId = openSessionRes.body.data.session._id as string;

    const orderRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/orders`)
      .send({
        qrToken: restA.qrToken,
        idempotencyKey: 'e2e-order-key-001',
        customerName: 'Priya',
        items: [{ menuItemId: restA.itemId, quantity: 2 }],
      });
    expect(orderRes.status).toBe(201);

    // Increase live menu item price AFTER ordering (bill must preserve historical snapshot!)
    await request(app)
      .put(`/api/v1/menu/items/${restA.itemId}`)
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ price: 999 });

    // Kitchen KDS queue checks & RBAC checks
    const kdsQueue = await request(app)
      .get('/api/v1/kitchen/orders')
      .set('Authorization', `Bearer ${chef.token}`);
    expect(kdsQueue.status).toBe(200);
    expect(kdsQueue.body.data.counts.NEW).toBe(1);
    const orderId = kdsQueue.body.data.columns.NEW[0].id as string;

    // Waiter is denied kitchen queue management
    const waiterKitchenDenied = await request(app)
      .post(`/api/v1/kitchen/orders/${orderId}/start`)
      .set('Authorization', `Bearer ${waiter.token}`);
    expect(waiterKitchenDenied.status).toBe(403);

    // Reject illegal state transition RECEIVED -> SERVED directly
    const invalidSkip = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ status: 'SERVED' });
    expect(invalidSkip.status).toBe(409);
    expect(invalidSkip.body.error.code).toBe('INVALID_ORDER_TRANSITION');

    // Valid KDS lifecycle: Accept -> Priority/Delay/Notes -> Start -> Ready
    await request(app)
      .post(`/api/v1/kitchen/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${chef.token}`)
      .expect(200);
    await request(app)
      .patch(`/api/v1/kitchen/orders/${orderId}/priority`)
      .set('Authorization', `Bearer ${chef.token}`)
      .send({ priority: 'URGENT' })
      .expect(200);
    await request(app)
      .patch(`/api/v1/kitchen/orders/${orderId}/notes`)
      .set('Authorization', `Bearer ${chef.token}`)
      .send({ internalNotes: 'Extra basil' })
      .expect(200);
    await request(app)
      .post(`/api/v1/kitchen/orders/${orderId}/start`)
      .set('Authorization', `Bearer ${chef.token}`)
      .expect(200);
    const readyRes = await request(app)
      .post(`/api/v1/kitchen/orders/${orderId}/ready`)
      .set('Authorization', `Bearer ${chef.token}`);
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.data.status).toBe('READY');

    // Cross-tenant isolation check on kitchen/orders/bills
    const crossOrderRes = await request(app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${restB.ownerToken}`);
    expect(crossOrderRes.status).toBe(404);

    // Waiter sees order in serving-queue & marks SERVED
    const sqRes = await request(app)
      .get('/api/v1/staff/serving-queue')
      .set('Authorization', `Bearer ${waiter.token}`);
    expect(sqRes.status).toBe(200);
    expect(sqRes.body.data.readyOrders).toHaveLength(1);
    expect(sqRes.body.data.myAssignments.assignedTableIds).toContain(restA.tableId);

    const serveRes = await request(app)
      .patch(`/api/v1/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .send({ status: 'SERVED' });
    expect(serveRes.status).toBe(200);

    // Customer sends service request + duplicate cooldown rejected (409)
    const sr1 = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/service-requests`)
      .send({ qrToken: restA.qrToken, requestType: 'WATER', description: '2 chilled waters' });
    expect(sr1.status).toBe(201);
    const serviceReqId = sr1.body.data.id as string;

    const srDup = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/service-requests`)
      .send({ qrToken: restA.qrToken, requestType: 'WATER' });
    expect(srDup.status).toBe(409);

    await request(app)
      .patch(`/api/v1/service-requests/${serviceReqId}/accept`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .send({})
      .expect(200);
    await request(app)
      .patch(`/api/v1/service-requests/${serviceReqId}/in-progress`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .expect(200);
    await request(app)
      .patch(`/api/v1/service-requests/${serviceReqId}/complete`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .expect(200);

    // Safe session closure MUST block while order/bill is unpaid!
    const blockedClose = await request(app)
      .post(`/api/v1/tables/${restA.tableId}/sessions/${sessionId}/close`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .send({});
    expect(blockedClose.status).toBe(409);

    // Generate Bill (snapshot preserves price=500 -> subtotal=1000, total=1150)
    const billRes = await request(app)
      .post('/api/v1/billing/bills/generate')
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ tableSessionId: sessionId });
    expect(billRes.status).toBe(200);
    const billId = billRes.body.data.id as string;
    expect(billRes.body.data.subtotal).toBe(1000);
    expect(billRes.body.data.totalAmount).toBe(1150);

    // Analytics BEFORE payment: collectedPaidRevenue must be 0 while unpaidOrdersValue = 1150!
    const analyticsBefore = await request(app)
      .get('/api/v1/analytics/overview?range=today')
      .set('Authorization', `Bearer ${restA.ownerToken}`);
    expect(analyticsBefore.status).toBe(200);
    expect(analyticsBefore.body.data.kpis.collectedPaidRevenue).toBe(0);
    expect(analyticsBefore.body.data.kpis.unpaidOrdersValue).toBe(1150);

    // Unconfigured online payment provider returns honest 503 without faking PAID
    const unconfiguredPay = await request(app)
      .post('/api/v1/payments/create')
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ billId, provider: 'RAZORPAY', idempotencyKey: 'rz-unconf-0001' });
    expect(unconfiguredPay.status).toBe(503);
    expect(unconfiguredPay.body.error.code).toBe('PAYMENT_PROVIDER_UNCONFIGURED');

    // Waiter cannot settle cash bills (requires BILLING_MANAGE), owner can!
    const waiterSettleDenied = await request(app)
      .post(`/api/v1/billing/bills/${billId}/settle`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .send({});
    expect(waiterSettleDenied.status).toBe(403);

    // Reject over-settlement amount
    const overPay = await request(app)
      .post(`/api/v1/billing/bills/${billId}/settle`)
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ amount: 5000 });
    expect(overPay.status).toBe(400);

    // Settle cash cleanly
    const settleRes = await request(app)
      .post(`/api/v1/billing/bills/${billId}/settle`)
      .set('Authorization', `Bearer ${restA.ownerToken}`)
      .send({ notes: 'Paid at counter' });
    expect(settleRes.status).toBe(200);
    expect(settleRes.body.data.paymentStatus).toBe('PAID');

    // Customer submits review (second attempt blocked as 409)
    const revRes = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/reviews`)
      .send({ qrToken: restA.qrToken, overallRating: 5, comment: 'Wonderful truffle pizza!' });
    expect(revRes.status).toBe(201);
    const revDup = await request(app)
      .post(`/api/v1/public/restaurants/${restA.slug}/reviews`)
      .send({ qrToken: restA.qrToken, overallRating: 4 });
    expect(revDup.status).toBe(409);

    // Close table session cleanly -> table goes to CLEANING -> Waiter marks CLEANED -> AVAILABLE
    const closeOk = await request(app)
      .post(`/api/v1/tables/${restA.tableId}/sessions/${sessionId}/close`)
      .set('Authorization', `Bearer ${waiter.token}`)
      .send({});
    expect(closeOk.status).toBe(200);
    expect(closeOk.body.data.tableStatus).toBe('CLEANING');

    const cleanedRes = await request(app)
      .post(`/api/v1/tables/${restA.tableId}/mark-cleaned`)
      .set('Authorization', `Bearer ${waiter.token}`);
    expect(cleanedRes.status).toBe(200);
    expect(cleanedRes.body.data.table.status).toBe('AVAILABLE');

    // Analytics AFTER payment: collectedPaidRevenue === 1150 & CSV download returns valid rows
    const analyticsAfter = await request(app)
      .get('/api/v1/analytics/overview?range=today')
      .set('Authorization', `Bearer ${restA.ownerToken}`);
    expect(analyticsAfter.body.data.kpis.collectedPaidRevenue).toBe(1150);
    expect(analyticsAfter.body.data.kpis.unpaidOrdersValue).toBe(0);
    expect(analyticsAfter.body.data.kpis.averageRating).toBe(5);

    const csvRes = await request(app)
      .get('/api/v1/analytics/export?range=today')
      .set('Authorization', `Bearer ${restA.ownerToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('Order Number');
    expect(csvRes.text).toContain('1150.00');
  });

  it('verifies online payment HMAC signatures, webhook deduplication, refunds & force-close audit logs', async () => {
    const rest = await onboardOwnerWithMenuAndTable('owner-pay@dine.com', 'Pay Bistro');

    const sessRes = await request(app)
      .post(`/api/v1/tables/${rest.tableId}/sessions/open`)
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({ guestCount: 2 });
    const sessionId = sessRes.body.data.session._id as string;

    await request(app)
      .post(`/api/v1/public/restaurants/${rest.slug}/orders`)
      .send({
        qrToken: rest.qrToken,
        idempotencyKey: 'pay-test-order-1',
        items: [{ menuItemId: rest.itemId, quantity: 1 }],
      })
      .expect(201);

    // Block close without payment, allow with forceOverride: true -> creates audit log
    const blocked = await request(app)
      .post(`/api/v1/tables/${rest.tableId}/sessions/${sessionId}/close`)
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({});
    expect(blocked.status).toBe(409);

    const billRes = await request(app)
      .post('/api/v1/billing/bills/generate')
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({ tableSessionId: sessionId });
    const billId = billRes.body.data.id as string;
    const totalMinor = billRes.body.data.totalAmountMinor as number;

    // Seed a pending Razorpay payment intent and verify HMAC signature & duplicate webhook handling
    process.env.RAZORPAY_KEY_ID = 'rzp_test_12345';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_secret_67890';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_webhook_secret_abc';

    const pendingPayment = await Payment.create({
      restaurantId: rest.restaurantId,
      billId,
      tableSessionId: sessionId,
      orderIds: billRes.body.data.orderIds,
      provider: 'RAZORPAY',
      providerOrderId: 'order_rz_001',
      amount: billRes.body.data.totalAmount,
      amountMinor: totalMinor,
      refundedAmount: 0,
      refundedAmountMinor: 0,
      currency: 'INR',
      status: 'PENDING',
      idempotencyKey: 'idem-rz-webhook-1',
    });

    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rz_999',
            order_id: 'order_rz_001',
          },
        },
      },
    });
    const validSig = crypto
      .createHmac('sha256', 'rzp_webhook_secret_abc')
      .update(webhookBody)
      .digest('hex');

    // Invalid signature rejected
    const badWebhook = await request(app)
      .post('/api/v1/public/payments/webhook?provider=RAZORPAY')
      .set('x-razorpay-signature', 'deadbeefdeadbeefdeadbeef')
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(badWebhook.status).toBe(401);

    // Valid webhook settles bill once
    const okWebhook = await request(app)
      .post('/api/v1/public/payments/webhook?provider=RAZORPAY')
      .set('x-razorpay-signature', validSig)
      .set('x-razorpay-event-id', 'evt_rz_unique_1')
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(okWebhook.status).toBe(200);
    expect(okWebhook.body.data.status).toBe('PAID');

    // Replay duplicate webhook event -> deduplicated, bill NOT double-paid!
    const dupWebhook = await request(app)
      .post('/api/v1/public/payments/webhook?provider=RAZORPAY')
      .set('x-razorpay-signature', validSig)
      .set('x-razorpay-event-id', 'evt_rz_unique_1')
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(dupWebhook.status).toBe(200);
    expect(dupWebhook.body.data.deduplicated).toBe(true);

    const updatedBill = await Bill.findById(billId).lean();
    expect(updatedBill?.paidAmountMinor).toBe(totalMinor);
    expect(updatedBill?.paymentStatus).toBe('PAID');

    // Full refund marks Payment REFUNDED & Bill REFUNDED
    const refundRes = await request(app)
      .post(`/api/v1/payments/${pendingPayment._id.toString()}/refund`)
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({ reason: 'Customer double billed offline' });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.data.status).toBe('REFUNDED');

    // Force-close unpaid/refunded session records explicit audit log
    const forceClose = await request(app)
      .post(`/api/v1/tables/${rest.tableId}/sessions/${sessionId}/close`)
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({ forceOverride: true, notes: 'Customer left, manager waived' });
    expect(forceClose.status).toBe(200);

    const forceAudit = await AuditLog.findOne({
      restaurantId: rest.restaurantId,
      action: 'table.session_force_closed',
    }).lean();
    expect(forceAudit).toBeTruthy();
  });

  it('enforces INR subscription plans (₹299 monthly, ₹1,194 6-month, ₹600 savings), custom trials, expiry, webhooks & tenant isolation', async () => {
    const superToken = await createVerifiedSuperAdmin();

    // 1. Verify INR plans & ₹600 savings calculation (no USD or table/staff/menu limits)
    const plansRes = await request(app)
      .get('/api/v1/admin/plans')
      .set('Authorization', `Bearer ${superToken}`);
    expect(plansRes.status).toBe(200);
    expect(plansRes.body.meta.currency).toBe('INR');
    expect(plansRes.body.data).toHaveLength(2);

    const monthlyPlan = plansRes.body.data.find((p: { code: string }) => p.code === 'MONTHLY');
    const sixMonthPlan = plansRes.body.data.find((p: { code: string }) => p.code === 'SIX_MONTHS');
    expect(monthlyPlan.amount).toBe(299);
    expect(monthlyPlan.amountPaise).toBe(29900);
    expect(monthlyPlan.currency).toBe('INR');
    expect(sixMonthPlan.amount).toBe(1194);
    expect(sixMonthPlan.amountPaise).toBe(119400);
    expect(sixMonthPlan.effectiveMonthlyAmount).toBe(199);
    expect(sixMonthPlan.currency).toBe('INR');
    expect(plansRes.body.meta.comparison.sixMonthMonthlyTotal).toBe(1794);
    expect(plansRes.body.meta.comparison.sixMonthPrice).toBe(1194);
    expect(plansRes.body.meta.comparison.savings).toBe(600);

    // Verify legacy plans (if present) are preserved historically but marked inactive
    await SubscriptionPlan.findOneAndUpdate(
      { code: 'STARTER' },
      { $setOnInsert: { name: 'Legacy Starter', code: 'STARTER', monthlyPrice: 49, yearlyPrice: 490, currency: 'USD', isActive: true } },
      { upsert: true }
    );
    await request(app).get('/api/v1/admin/plans').set('Authorization', `Bearer ${superToken}`).expect(200);
    const legacyStarter = await SubscriptionPlan.findOne({ code: 'STARTER' });
    expect(legacyStarter?.isActive).toBe(false);

    // 2. Custom trial duration (21 days) applied to newly onboarded restaurant
    await request(app)
      .patch('/api/v1/admin/trial-config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ enabled: true, durationDays: 21 })
      .expect(200);

    const restTrial = await onboardOwnerWithMenuAndTable('owner-trial21@plan.com', 'Trial 21 Cafe');
    const ownerSubRes = await request(app)
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`);
    expect(ownerSubRes.status).toBe(200);
    expect(ownerSubRes.body.data.subscription.status).toBe('TRIALING');
    expect(ownerSubRes.body.data.subscription.trialRemainingDays).toBeGreaterThanOrEqual(20);
    expect(ownerSubRes.body.data.bannerMessage).toBe(
      'Your free trial is active. Choose a subscription plan whenever you are ready.'
    );

    // Creating additional tables is allowed without artificial quota restrictions
    await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`)
      .send({ tableNumber: 'T-02', capacity: 4, floor: 'Main' })
      .expect(201);

    // 3. Free trial disabled -> new restaurant receives EXPIRED (no trial) & is directed to subscribe
    await request(app)
      .patch('/api/v1/admin/trial-config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ enabled: false })
      .expect(200);

    await request(app).post('/api/v1/auth/register').send({
      name: 'Owner No Trial Bistro',
      email: 'owner-notrial@plan.com',
      phone: '+91 9876543210',
      password: 'OwnerPassword123!',
      confirmPassword: 'OwnerPassword123!',
      acceptTerms: true,
    });
    const noTrialVerifyToken = extractTokenFromPreviewUrl(
      emailService.getRecentDevPreviews()[0]?.actionUrl
    );
    const noTrialVerifyRes = await request(app)
      .post('/api/v1/auth/verify-email')
      .send({ token: noTrialVerifyToken });
    const noTrialOnboardRes = await request(app)
      .post('/api/v1/onboarding/restaurant')
      .set('Authorization', `Bearer ${noTrialVerifyRes.body.data.accessToken}`)
      .send({
        name: 'No Trial Bistro',
        email: 'owner-notrial@plan.com',
        phone: '+91 9876500000',
        restaurantType: 'Casual Dining',
        address: {
          street: '22 Park Street',
          city: 'Kolkata',
          state: 'WB',
          postalCode: '700016',
          country: 'India',
        },
      });
    expect(noTrialOnboardRes.status).toBe(201);
    const restNoTrial = {
      ownerToken: noTrialOnboardRes.body.data.accessToken as string,
      restaurantId: noTrialOnboardRes.body.data.restaurant._id as string,
    };

    const noTrialSub = await request(app)
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${restNoTrial.ownerToken}`);
    expect(noTrialSub.status).toBe(200);
    expect(noTrialSub.body.data.subscription.status).toBe('EXPIRED');

    // Re-enable trial for remaining assertions
    await request(app)
      .patch('/api/v1/admin/trial-config')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ enabled: true, durationDays: 14 })
      .expect(200);

    // 4. Trial expiry transitions TRIALING -> EXPIRED, blocks writes, preserves historical reads
    await Subscription.findOneAndUpdate(
      { restaurantId: restTrial.restaurantId },
      {
        $set: {
          status: 'TRIALING',
          planCode: 'TRIAL',
          trialEndDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          expiryDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          endDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        },
      }
    );

    const expiredSubRes = await request(app)
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`);
    expect(expiredSubRes.status).toBe(200);
    expect(expiredSubRes.body.data.subscription.status).toBe('EXPIRED');
    expect(expiredSubRes.body.data.bannerMessage).toBe(
      'Your free trial has ended. Subscribe to continue using the platform.'
    );

    const expiredWrite = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`)
      .send({
        categoryId: restTrial.categoryId,
        name: 'Blocked Dessert',
        price: 120,
      });
    expect(expiredWrite.status).toBe(403);
    expect(expiredWrite.body.error.code).toBe('SUBSCRIPTION_EXPIRED');

    const historicalRead = await request(app)
      .get('/api/v1/analytics/overview?range=7d')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`);
    expect(historicalRead.status).toBe(200);

    // 5. Manual trial extension with audit reason
    await request(app)
      .post(`/api/v1/admin/subscriptions/${restTrial.restaurantId}/extend-trial`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ extraDays: 10, reason: 'Onboarding assistance for POS setup' })
      .expect(200);

    // 6. Payment verification, failed payment rejection, duplicate webhook & tenant isolation
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_wh_secret';

    const pendingOrder = await SubscriptionPayment.create({
      restaurantId: restTrial.restaurantId,
      planCode: 'SIX_MONTHS',
      planName: '6-Month Plan',
      billingDurationMonths: 6,
      amount: 1194,
      amountPaise: 119400,
      currency: 'INR',
      provider: 'RAZORPAY',
      providerOrderId: 'order_rzp_sub_001',
      status: 'PENDING',
      idempotencyKey: 'idem-sub-001',
    });

    // Invalid signature -> failed payment, does NOT activate
    const invalidVerify = await request(app)
      .post('/api/v1/billing/subscription/verify')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`)
      .send({
        provider: 'RAZORPAY',
        providerOrderId: 'order_rzp_sub_001',
        providerPaymentId: 'pay_rzp_bad',
        providerSignature: '0'.repeat(64),
      });
    expect(invalidVerify.status).toBe(400);
    expect(invalidVerify.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    // Tenant isolation: another restaurant owner cannot verify restTrial's order
    const crossTenantVerify = await request(app)
      .post('/api/v1/billing/subscription/verify')
      .set('Authorization', `Bearer ${restNoTrial.ownerToken}`)
      .send({
        provider: 'RAZORPAY',
        providerOrderId: 'order_rzp_sub_001',
        providerPaymentId: 'pay_rzp_001',
        providerSignature: '0'.repeat(64),
      });
    expect(crossTenantVerify.status).toBe(404);

    // Valid webhook activates SIX_MONTHS ₹1,194 subscription; duplicate webhook is deduplicated
    pendingOrder.status = 'PENDING';
    await pendingOrder.save();
    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_rzp_sub_001', order_id: 'order_rzp_sub_001' } } },
    });
    const whSig = crypto
      .createHmac('sha256', 'rzp_wh_secret')
      .update(webhookBody)
      .digest('hex');

    const wh1 = await request(app)
      .post('/api/v1/billing/subscription/webhooks/RAZORPAY')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_sub_001')
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(wh1.status).toBe(200);
    expect(wh1.body.data.deduplicated).toBe(false);

    const activeAfterWh = await request(app)
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`);
    expect(activeAfterWh.body.data.subscription.status).toBe('ACTIVE');
    expect(activeAfterWh.body.data.subscription.planCode).toBe('SIX_MONTHS');
    expect(activeAfterWh.body.data.subscription.amount).toBe(1194);
    const expiryAfterFirstPayment = new Date(activeAfterWh.body.data.subscription.expiryDate).getTime();

    const wh2 = await request(app)
      .post('/api/v1/billing/subscription/webhooks/RAZORPAY')
      .set('x-razorpay-signature', whSig)
      .set('x-razorpay-event-id', 'evt_sub_001')
      .set('Content-Type', 'application/json')
      .send(webhookBody);
    expect(wh2.status).toBe(200);
    expect(wh2.body.data.deduplicated).toBe(true);

    // Renewal via signed client verification extends expiry further
    await SubscriptionPayment.create({
      restaurantId: restTrial.restaurantId,
      planCode: 'MONTHLY',
      planName: 'Monthly Plan',
      billingDurationMonths: 1,
      amount: 299,
      amountPaise: 29900,
      currency: 'INR',
      provider: 'RAZORPAY',
      providerOrderId: 'order_rzp_renew_002',
      status: 'PENDING',
      idempotencyKey: 'idem-sub-002',
    });
    const renewSig = crypto
      .createHmac('sha256', 'rzp_test_secret')
      .update('order_rzp_renew_002|pay_rzp_renew_002')
      .digest('hex');
    const fetchSpy = vi.spyOn(paymentProviderService, 'fetchGatewayPayment').mockResolvedValueOnce({
      id: 'pay_rzp_renew_002',
      order_id: 'order_rzp_renew_002',
      amount: 29900,
      currency: 'INR',
      status: 'captured',
      captured: true,
    });
    await request(app)
      .post('/api/v1/billing/subscription/verify')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`)
      .send({
        provider: 'RAZORPAY',
        providerOrderId: 'order_rzp_renew_002',
        providerPaymentId: 'pay_rzp_renew_002',
        providerSignature: renewSig,
      })
      .expect(200);
    fetchSpy.mockRestore();

    const renewedSub = await request(app)
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${restTrial.ownerToken}`);
    expect(new Date(renewedSub.body.data.subscription.expiryDate).getTime()).toBeGreaterThan(
      expiryAfterFirstPayment
    );

    // Cancellation & audit verification
    await request(app)
      .post(`/api/v1/admin/subscriptions/${restTrial.restaurantId}/cancel`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'Owner requested seasonal pause' })
      .expect(200);

    const auditLogsRes = await request(app)
      .get('/api/v1/admin/audit-logs?action=admin.')
      .set('Authorization', `Bearer ${superToken}`);
    expect(auditLogsRes.status).toBe(200);
    expect(auditLogsRes.body.data.length).toBeGreaterThan(0);
  });

  it('supports Super Admin full governance suite (onboarding, provisioning, finance, roles matrix, integrations, health) & configurable Manager permissions', async () => {
    const superToken = await createVerifiedSuperAdmin();
    const rest = await onboardOwnerWithMenuAndTable('owner-mgr@bistro.com', 'Mgr Bistro');

    // Invite a Manager and test configurable custom permissions
    const mgr = await inviteAndAcceptStaff(
      rest.ownerToken,
      'manager@bistro.com',
      'Manager Priya',
      'MANAGER'
    );

    const teamList = await request(app)
      .get('/api/v1/staff')
      .set('Authorization', `Bearer ${rest.ownerToken}`);
    const mgrMembership = teamList.body.data.find(
      (m: { email: string }) => m.email === 'manager@bistro.com'
    );

    // Restrict Manager permissions to ONLY menu:read & dashboard:read (revoking orders:read)
    await request(app)
      .patch(`/api/v1/staff/${mgrMembership.id}/permissions`)
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({ permissions: ['menu:read', 'dashboard:read'] })
      .expect(200);

    const deniedOrders = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${mgr.token}`);
    expect(deniedOrders.status).toBe(403);

    // Grant Manager wifi:manage + orders:read -> allowed!
    await request(app)
      .patch(`/api/v1/staff/${mgrMembership.id}/permissions`)
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .send({ permissions: ['orders:read', 'wifi:manage'] })
      .expect(200);

    await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${mgr.token}`)
      .expect(200);

    // Non-Super-Admin must be denied Super Admin endpoints
    await request(app)
      .get('/api/v1/admin/system-health')
      .set('Authorization', `Bearer ${rest.ownerToken}`)
      .expect(403);

    // Super Admin creates a restaurant tenant + updates onboarding
    const createdRest = await request(app)
      .post('/api/v1/admin/restaurants')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        name: 'Saffron Palace',
        email: 'contact@saffronpalace.com',
        phone: '+91 9988776655',
        restaurantType: 'Fine Dining',
        street: '14 Residency Road',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560025',
        country: 'India',
        ownerName: 'Vikram Rao',
        ownerEmail: 'vikram@saffronpalace.com',
        ownerPassword: 'OwnerPassword123!',
        planCode: 'SIX_MONTHS',
      });
    expect(createdRest.status).toBe(201);
    const createdRestId = createdRest.body.data.id as string;

    const onboardHold = await request(app)
      .patch(`/api/v1/admin/restaurants/${createdRestId}/onboarding`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ onboardingStatus: 'INCOMPLETE', reason: 'Pending GST verification' });
    expect(onboardHold.status).toBe(200);
    expect(onboardHold.body.data.onboardingStatus).toBe('INCOMPLETE');

    const onboardApprove = await request(app)
      .patch(`/api/v1/admin/restaurants/${createdRestId}/onboarding`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ onboardingStatus: 'COMPLETED', restaurantStatus: 'ACTIVE' });
    expect(onboardApprove.status).toBe(200);

    // Verify Dashboard telemetry, Analytics, Invoices, Payments, Roles Matrix, Integrations, Notifications, Health
    const dash = await request(app)
      .get('/api/v1/admin/dashboard?range=30d')
      .set('Authorization', `Bearer ${superToken}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.metrics.totalRestaurants).toBeGreaterThanOrEqual(2);
    expect(dash.body.data.growthSeries).toHaveLength(6);
    expect(dash.body.data.planDistribution).toHaveLength(3);

    await request(app)
      .get('/api/v1/admin/analytics?range=30d')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    await request(app)
      .get('/api/v1/admin/invoices')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    await request(app)
      .get('/api/v1/admin/payments')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    const rolesMatrix = await request(app)
      .get('/api/v1/admin/roles-matrix')
      .set('Authorization', `Bearer ${superToken}`);
    expect(rolesMatrix.status).toBe(200);
    expect(rolesMatrix.body.data.roles).toHaveLength(6);

    const integrations = await request(app)
      .get('/api/v1/admin/integrations')
      .set('Authorization', `Bearer ${superToken}`);
    expect(integrations.status).toBe(200);
    expect(integrations.body.data.database.status).toBe('connected');

    const testMail = await request(app)
      .post('/api/v1/admin/integrations/test-email')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ toEmail: 'qa@smartrestaurant.local' });
    expect(testMail.status).toBe(200);

    await request(app)
      .get('/api/v1/admin/notifications-center')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    const health = await request(app)
      .get('/api/v1/admin/system-health')
      .set('Authorization', `Bearer ${superToken}`);
    expect(health.status).toBe(200);
    expect(health.body.data.overallStatus).toBe('HEALTHY');
    expect(health.body.data.database.reachable).toBe(true);
  });
});
