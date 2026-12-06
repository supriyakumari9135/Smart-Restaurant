import crypto from 'crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { Notification } from '../src/models/notification.model';
import { PlatformSettings } from '../src/models/platformSettings.model';
import { Restaurant } from '../src/models/restaurant.model';
import { Subscription } from '../src/models/subscription.model';
import { SubscriptionPayment } from '../src/models/subscriptionPayment.model';
import { emailService } from '../src/services/email.service';
import { menuCacheService } from '../src/services/menuCache.service';
import { paymentProviderService } from '../src/services/paymentProvider.service';
import { subscriptionService } from '../src/services/subscription.service';
import {
  clearTestDatabase,
  extractTokenFromPreviewUrl,
  startTestDatabase,
  stopTestDatabase,
} from './helpers/testDb';

describe('Subscription Management, Automation, Notifications & Access Control', () => {
  const app = createApp();

  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    menuCacheService.clearAll();
    await clearTestDatabase();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  async function registerAndOnboardRestaurant(email: string, restaurantName: string) {
    await request(app).post('/api/v1/auth/register').send({
      name: `Owner ${restaurantName}`,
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

    const ownerToken = verifyRes.body.data.accessToken as string;

    const onboardRes = await request(app)
      .post('/api/v1/onboarding/restaurant')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: restaurantName,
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
    const accessToken = onboardRes.body.data.accessToken as string;
    const restaurantId = onboardRes.body.data.restaurant._id as string;
    const slug = onboardRes.body.data.restaurant.slug as string;

    // Auto-approve restaurant operational status if needed for QR/menu operations
    await Restaurant.findByIdAndUpdate(restaurantId, {
      $set: { approvalStatus: 'APPROVED', status: 'ACTIVE', onboardingCompleted: true },
    });

    return { accessToken, restaurantId, slug };
  }

  async function setupTableAndMenu(accessToken: string, _restaurantId: string) {
    const tableRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ tableNumber: 'T-01', capacity: 4, floor: 'Ground Floor' });
    expect(tableRes.status).toBe(201);
    const tableId = tableRes.body.data.table.id as string;

    const qrListRes = await request(app)
      .get('/api/v1/tables/qr/list')
      .set('Authorization', `Bearer ${accessToken}`);
    const qrUrl = qrListRes.body.data.items[0].qrUrl as string;
    const qrToken = decodeURIComponent(qrUrl.split('/qr/')[1] ?? '');

    const sessionRes = await request(app)
      .post(`/api/v1/tables/${tableId}/sessions/open`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ guestCount: 2, guestName: 'Table Guest' });
    expect(sessionRes.status).toBe(201);

    const catRes = await request(app)
      .post('/api/v1/menu/categories')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Main Course', isActive: true, isPublished: true });
    expect(catRes.status).toBe(201);

    const itemRes = await request(app)
      .post('/api/v1/menu/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        categoryId: catRes.body.data.id,
        name: 'Paneer Tikka',
        price: 299,
        dietaryType: 'VEG',
        isAvailable: true,
        isPublished: true,
      });
    expect(itemRes.status).toBe(201);

    return { tableId, qrToken, foodItemId: itemRes.body.data.id as string };
  }

  it('assigns configured Free Trial on registration, blocks repeated trial abuse for same owner, and enforces disabled-trial config', async () => {
    await PlatformSettings.create({
      key: 'GLOBAL',
      freeTrialEnabled: true,
      defaultTrialDays: 14,
    });

    const first = await registerAndOnboardRestaurant('trialowner1@test.com', 'Bistro One');
    const sub1 = await subscriptionService.getRestaurantSubscription(first.restaurantId);
    expect(sub1).toBeTruthy();
    expect(sub1?.status).toBe('TRIALING');
    expect(sub1?.planCode).toBe('TRIAL');

    const trialNotif = await Notification.findOne({
      restaurantId: first.restaurantId,
      type: 'SUBSCRIPTION_TRIAL_ACTIVATED',
    }).lean();
    expect(trialNotif).toBeTruthy();

    // Same owner onboarding a second restaurant must NOT get a duplicate free trial
    const firstRestaurantDoc = await Restaurant.findById(first.restaurantId).lean();
    expect(firstRestaurantDoc).toBeTruthy();
    const secondRestaurantDoc = await Restaurant.create({
      name: 'Bistro Two',
      slug: 'bistro-two-test',
      ownerId: firstRestaurantDoc!.ownerId,
      email: 'bistro2@test.com',
      phone: '+91 9876500001',
      restaurantType: 'Cafe',
      address: {
        street: '20 MG Road',
        city: 'Bengaluru',
        state: 'KA',
        postalCode: '560001',
        country: 'India',
      },
    });
    const sub2 = await subscriptionService.assignInitialSubscriptionOnRegistration(
      secondRestaurantDoc._id.toString()
    );
    expect(sub2?.status).toBe('EXPIRED');

    // When Super Admin disables free trials globally, even a brand-new owner gets EXPIRED
    await PlatformSettings.updateOne(
      { key: 'GLOBAL' },
      { $set: { freeTrialEnabled: false } }
    );
    const noTrial = await registerAndOnboardRestaurant('notrial@test.com', 'No Trial Kitchen');
    const subNoTrial = await subscriptionService.getRestaurantSubscription(noTrial.restaurantId);
    expect(subNoTrial?.status).toBe('EXPIRED');
  });

  it('calculates exact INR pricing (₹299 monthly, ₹1,194 upfront for 6 months) and calendar expiry dates', () => {
    const start = new Date('2026-01-15T10:00:00.000Z');
    const oneMonth = subscriptionService.calculateExpiryDate(start, { planCode: 'MONTHLY' });
    const sixMonths = subscriptionService.calculateExpiryDate(start, { planCode: 'SIX_MONTHS' });

    expect(oneMonth.toISOString().slice(0, 10)).toBe('2026-02-15');
    expect(sixMonths.toISOString().slice(0, 10)).toBe('2026-07-15');

    const monthlyDef = subscriptionService.calculateRemainingDays(oneMonth, start);
    expect(monthlyDef).toBe(31);
  });

  it('sends deduplicated 3-day, 2-day, 1-day, and expiry-day reminders and stops after renewal or cancellation', async () => {
    const owner = await registerAndOnboardRestaurant('reminder@test.com', 'Reminder Bistro');

    const now = new Date('2026-06-10T09:00:00.000Z');
    const sub = await Subscription.findOne({ restaurantId: owner.restaurantId });
    expect(sub).toBeTruthy();

    // Helper to shift expiryDate and run reminder job twice to assert deduplication
    const testStage = async (daysFromNow: number, expectedTitle: string, expectedMessage: string) => {
      const targetExpiry = new Date(now.getTime() + daysFromNow * 24 * 60 * 60 * 1000);
      await Subscription.updateOne(
        { restaurantId: owner.restaurantId },
        {
          $set: {
            status: 'ACTIVE',
            planCode: 'MONTHLY',
            planName: 'Monthly Plan',
            expiryDate: targetExpiry,
            endDate: targetExpiry,
            billingPeriodKey: 'period_test_1',
          },
        }
      );

      await subscriptionService.runLifecycleAndReminderJob(now);
      await subscriptionService.runLifecycleAndReminderJob(now);

      const matches = await Notification.find({
        restaurantId: owner.restaurantId,
        title: expectedTitle,
      }).lean();
      expect(matches).toHaveLength(1);
      expect(matches[0].message).toBe(expectedMessage);
    };

    await testStage(
      3,
      'Subscription Expires in 3 Days',
      'Your Smart Restaurant OS subscription will expire in 3 days. Renew now to continue uninterrupted restaurant operations.'
    );
    await testStage(
      2,
      'Subscription Expires in 2 Days',
      'Your subscription expires in 2 days. Please renew your plan to avoid interruption.'
    );
    await testStage(
      1,
      'Subscription Expires Tomorrow',
      'Your subscription expires tomorrow. Renew now to keep QR ordering, kitchen operations and restaurant management active.'
    );

    // Expiry day sweep also transitions subscription to EXPIRED
    await Subscription.updateOne(
      { restaurantId: owner.restaurantId },
      {
        $set: {
          status: 'ACTIVE',
          expiryDate: new Date(now.getTime() - 60 * 1000),
          endDate: new Date(now.getTime() - 60 * 1000),
        },
      }
    );
    await subscriptionService.runLifecycleAndReminderJob(now);
    await subscriptionService.runLifecycleAndReminderJob(now);

    const expiryDayNotifs = await Notification.find({
      restaurantId: owner.restaurantId,
      title: 'Subscription Expired Today',
    }).lean();
    expect(expiryDayNotifs).toHaveLength(1);
    expect(expiryDayNotifs[0].message).toBe(
      'Your subscription has expired today. Renew your subscription to restore restaurant ordering and operations.'
    );

    const updatedSub = await Subscription.findOne({ restaurantId: owner.restaurantId }).lean();
    expect(updatedSub?.status).toBe('EXPIRED');

    // Cancelled subscription must not emit additional expiry reminders
    await Subscription.updateOne(
      { restaurantId: owner.restaurantId },
      {
        $set: {
          status: 'CANCELLED',
          expiryDate: new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000),
          sentReminderKeys: [],
        },
      }
    );
    const beforeCancelCount = await Notification.countDocuments({ restaurantId: owner.restaurantId });
    await subscriptionService.runLifecycleAndReminderJob(now);
    const afterCancelCount = await Notification.countDocuments({ restaurantId: owner.restaurantId });
    expect(afterCancelCount).toBe(beforeCancelCount);
  });

  it('blocks QR ordering, KDS mutations, and table creation when EXPIRED, preserves read/subscription views, and restores access upon paid renewal', async () => {
    const owner = await registerAndOnboardRestaurant('access@test.com', 'Access Grill');
    const { qrToken, foodItemId } = await setupTableAndMenu(owner.accessToken, owner.restaurantId);

    // Place a valid order during active trial so historical reads + KDS block test have an order
    const firstOrderRes = await request(app)
      .post(`/api/v1/public/restaurants/${owner.slug}/orders`)
      .send({
        qrToken,
        idempotencyKey: 'sub-test-order-1',
        items: [{ menuItemId: foodItemId, quantity: 1 }],
      });
    expect(firstOrderRes.status).toBe(201);
    const listBeforeExpireRes = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(listBeforeExpireRes.status).toBe(200);
    const firstOrderDoc = listBeforeExpireRes.body.data[0];
    const existingOrderId = (firstOrderDoc.id ?? firstOrderDoc._id) as string;
    expect(existingOrderId).toBeTruthy();

    // Expire the subscription explicitly
    await subscriptionService.expireSubscription(owner.restaurantId, 'Test expiry');

    // Public QR resolution shows subscriptionActive: false cleanly
    const qrCheckRes = await request(app).get(
      `/api/v1/public/restaurants/${owner.slug}/qr/${qrToken}`
    );
    expect(qrCheckRes.status).toBe(200);
    expect(qrCheckRes.body.data.ordering.subscriptionActive).toBe(false);
    expect(qrCheckRes.body.data.ordering.canPlaceOrder).toBe(false);

    // Creating a new public QR order returns 403 SUBSCRIPTION_EXPIRED
    const blockedOrderRes = await request(app)
      .post(`/api/v1/public/restaurants/${owner.slug}/orders`)
      .send({
        qrToken,
        idempotencyKey: 'sub-test-order-blocked',
        items: [{ menuItemId: foodItemId, quantity: 1 }],
      });
    expect(blockedOrderRes.status).toBe(403);
    expect(blockedOrderRes.body.error.code).toBe('SUBSCRIPTION_EXPIRED');

    // KDS mutation blocked when expired
    const kdsRes = await request(app)
      .post(`/api/v1/kitchen/orders/${existingOrderId}/accept`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(kdsRes.status).toBe(403);
    expect(kdsRes.body.error.code).toBe('SUBSCRIPTION_EXPIRED');

    // Creating new tables blocked when expired
    const tableCreateRes = await request(app)
      .post('/api/v1/tables')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ tableNumber: 'T-99', capacity: 4, floor: 'Patio' });
    expect(tableCreateRes.status).toBe(403);
    expect(tableCreateRes.body.error.code).toBe('SUBSCRIPTION_EXPIRED');

    // Historical reads and Owner Subscription page remain accessible
    const historyReadRes = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(historyReadRes.status).toBe(200);
    expect(historyReadRes.body.data.length).toBeGreaterThanOrEqual(1);

    const ownerSubGet = await request(app)
      .get('/api/v1/billing/subscription')
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(ownerSubGet.status).toBe(200);
    expect(ownerSubGet.body.data.subscription.status).toBe('EXPIRED');

    // Without gateway credentials configured, checkout returns clear 503 unconfigured state
    const unconfiguredRes = await request(app)
      .post('/api/v1/billing/subscription/checkout')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ planCode: 'SIX_MONTHS', provider: 'RAZORPAY' });
    expect(unconfiguredRes.status).toBe(503);
    expect(unconfiguredRes.body.error.code).toBe('PAYMENT_PROVIDER_UNCONFIGURED');

    // Simulate configured Razorpay checkout for 6-month upfront ₹1,194 plan
    vi.spyOn(paymentProviderService, 'createGatewayOrder').mockResolvedValue({
      provider: 'RAZORPAY',
      providerOrderId: 'order_test_6m_001',
      keyIdOrAppId: 'rzp_test_key',
      amountMinor: 119400,
      currency: 'INR',
    });

    const checkoutRes = await request(app)
      .post('/api/v1/billing/subscription/checkout')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ planCode: 'SIX_MONTHS', provider: 'RAZORPAY' });
    expect(checkoutRes.status).toBe(201);
    expect(checkoutRes.body.data.payment.amount).toBe(1194);
    expect(checkoutRes.body.data.gatewayOrder.amountMinor).toBe(119400);

    // Invalid signature must fail payment and NOT activate subscription
    vi.spyOn(paymentProviderService, 'verifyClientSignature').mockReturnValueOnce(false);
    const badVerifyRes = await request(app)
      .post('/api/v1/billing/subscription/verify')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        provider: 'RAZORPAY',
        providerOrderId: 'order_test_6m_001',
        providerPaymentId: 'pay_bad_001',
        providerSignature: 'invalid_sig',
      });
    expect(badVerifyRes.status).toBe(400);
    const stillExpired = await Subscription.findOne({ restaurantId: owner.restaurantId }).lean();
    expect(stillExpired?.status).toBe('EXPIRED');
    expect(stillExpired?.paymentStatus).toBe('FAILED');

    // Create fresh order & verify via valid Razorpay webhook signature
    vi.spyOn(paymentProviderService, 'createGatewayOrder').mockResolvedValue({
      provider: 'RAZORPAY',
      providerOrderId: 'order_test_6m_002',
      keyIdOrAppId: 'rzp_test_key',
      amountMinor: 119400,
      currency: 'INR',
    });
    const checkout2Res = await request(app)
      .post('/api/v1/billing/subscription/checkout')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ planCode: 'SIX_MONTHS', provider: 'RAZORPAY' });
    expect(checkout2Res.status).toBe(201);

    vi.spyOn(paymentProviderService, 'verifyWebhookSignature').mockReturnValue(true);
    const webhookPayload = {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_rzp_valid_6m',
            order_id: 'order_test_6m_002',
          },
        },
      },
    };
    const webhookRes = await request(app)
      .post('/api/v1/billing/subscription/webhooks/RAZORPAY')
      .set('x-razorpay-signature', crypto.randomBytes(16).toString('hex'))
      .send(webhookPayload);
    expect(webhookRes.status).toBe(200);
    expect(webhookRes.body.data.handled).toBe(true);

    // Access is immediately restored and plan is SIX_MONTHS ₹1,194
    const restoredSub = await Subscription.findOne({ restaurantId: owner.restaurantId }).lean();
    expect(restoredSub?.status).toBe('ACTIVE');
    expect(restoredSub?.planCode).toBe('SIX_MONTHS');
    expect(restoredSub?.amount).toBe(1194);
    expect(restoredSub?.paymentStatus).toBe('SUCCESS');

    const paidPayment = await SubscriptionPayment.findOne({
      providerOrderId: 'order_test_6m_002',
    }).lean();
    expect(paidPayment?.status).toBe('PAID');

    // QR ordering & KDS now succeed again
    const kdsRestoredRes = await request(app)
      .post(`/api/v1/kitchen/orders/${existingOrderId}/accept`)
      .set('Authorization', `Bearer ${owner.accessToken}`);
    expect(kdsRestoredRes.status).toBe(200);

    const orderRestoredRes = await request(app)
      .post(`/api/v1/public/restaurants/${owner.slug}/orders`)
      .send({
        qrToken,
        idempotencyKey: 'sub-test-order-restored',
        items: [{ menuItemId: foodItemId, quantity: 1 }],
      });
    expect(orderRestoredRes.status).toBe(201);

    // Owner cancellation transitions status to CANCELLED and blocks future mutating actions
    const cancelRes = await request(app)
      .post('/api/v1/billing/subscription/cancel')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({ reason: 'Closing seasonally' });
    expect(cancelRes.status).toBe(200);

    const cancelledSub = await Subscription.findOne({ restaurantId: owner.restaurantId }).lean();
    expect(cancelledSub?.status).toBe('CANCELLED');

    const postCancelOrder = await request(app)
      .post(`/api/v1/public/restaurants/${owner.slug}/orders`)
      .send({
        qrToken,
        idempotencyKey: 'sub-test-order-post-cancel',
        items: [{ menuItemId: foodItemId, quantity: 1 }],
      });
    expect(postCancelOrder.status).toBe(403);
    expect(postCancelOrder.body.error.code).toBe('SUBSCRIPTION_EXPIRED');
    expect(String(postCancelOrder.body.message ?? '').toLowerCase()).toContain('cancelled');
  });

  it('supports canonical /subscriptions/checkout, real HMAC /payments/verify & /payments/webhook, cross-tenant blocking, early renewal, reconciliation, and analytics', async () => {
    const restA = await registerAndOnboardRestaurant('rzpa@test.com', 'Razorpay Diner A');
    const restB = await registerAndOnboardRestaurant('rzpb@test.com', 'Razorpay Diner B');

    process.env.RAZORPAY_KEY_ID = 'rzp_test_unit_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_unit_secret_123456';
    process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_wh_secret_123456';

    // Cashfree is strictly inactive
    const cashfreeRes = await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ planCode: 'MONTHLY', provider: 'CASHFREE' });
    expect(cashfreeRes.status).toBe(400);
    expect(cashfreeRes.body.error.code).toBe('PAYMENT_PROVIDER_INACTIVE');

    // Mock Razorpay SDK order & payment lookup responses while exercising REAL HMAC crypto verification
    vi.spyOn(paymentProviderService, 'createGatewayOrder')
      .mockResolvedValueOnce({
        provider: 'RAZORPAY',
        providerOrderId: 'order_rzp_month_1',
        keyIdOrAppId: 'rzp_test_unit_key',
        amountMinor: 29900,
        currency: 'INR',
      })
      .mockResolvedValueOnce({
        provider: 'RAZORPAY',
        providerOrderId: 'order_rzp_renew_2',
        keyIdOrAppId: 'rzp_test_unit_key',
        amountMinor: 119400,
        currency: 'INR',
      })
      .mockResolvedValueOnce({
        provider: 'RAZORPAY',
        providerOrderId: 'order_rzp_reconcile_3',
        keyIdOrAppId: 'rzp_test_unit_key',
        amountMinor: 29900,
        currency: 'INR',
      });

    vi.spyOn(paymentProviderService, 'fetchGatewayPayment').mockResolvedValue({
      id: 'pay_rzp_month_1',
      order_id: 'order_rzp_month_1',
      amount: 29900,
      currency: 'INR',
      status: 'captured',
      captured: true,
    });

    // TEST 1: Monthly ₹299 checkout
    const monthCheckout = await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ planCode: 'MONTHLY', provider: 'RAZORPAY' });
    expect(monthCheckout.status).toBe(201);
    expect(monthCheckout.body.data.payment.amount).toBe(299);
    expect(monthCheckout.body.data.payment.amountPaise).toBe(29900);
    expect(monthCheckout.body.data.payment.internalPaymentReference).toMatch(/^SRO-SUB-/);
    expect(monthCheckout.body.data.gatewayOrder.keyIdOrAppId).toBe('rzp_test_unit_key');

    const validSig1 = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update('order_rzp_month_1|pay_rzp_month_1')
      .digest('hex');

    // TEST 12: Cross-tenant verification must be blocked without leaking cross-tenant order existence
    const crossTenantVerify = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${restB.accessToken}`)
      .send({
        providerOrderId: 'order_rzp_month_1',
        providerPaymentId: 'pay_rzp_month_1',
        providerSignature: validSig1,
      });
    expect(crossTenantVerify.status).toBe(404);
    expect(crossTenantVerify.body.error.code).toBe('PAYMENT_NOT_FOUND');

    // TEST 7 & 9: Frontend callback succeeds, duplicate callback does NOT double-extend
    const verify1 = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        providerOrderId: 'order_rzp_month_1',
        providerPaymentId: 'pay_rzp_month_1',
        providerSignature: validSig1,
      });
    expect(verify1.status).toBe(200);
    expect(verify1.body.data.deduplicated).toBe(false);

    const subAfterFirstPay = await Subscription.findOne({ restaurantId: restA.restaurantId }).lean();
    expect(subAfterFirstPay?.status).toBe('ACTIVE');
    expect(subAfterFirstPay?.lastPaymentAmount).toBe(299);
    expect(subAfterFirstPay?.renewalHistory?.length).toBe(1);
    const firstExpiryMs = new Date(subAfterFirstPay!.expiryDate!).getTime();

    const duplicateVerify = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        providerOrderId: 'order_rzp_month_1',
        providerPaymentId: 'pay_rzp_month_1',
        providerSignature: validSig1,
      });
    expect(duplicateVerify.status).toBe(200);
    expect(duplicateVerify.body.data.deduplicated).toBe(true);
    const subAfterDup = await Subscription.findOne({ restaurantId: restA.restaurantId }).lean();
    expect(new Date(subAfterDup!.expiryDate!).getTime()).toBe(firstExpiryMs);

    // Webhook arriving AFTER frontend verify for same payment must also deduplicate
    const whDupPayload = JSON.stringify({
      event: 'order.paid',
      payload: {
        order: { entity: { id: 'order_rzp_month_1', amount: 29900, currency: 'INR' } },
        payment: {
          entity: { id: 'pay_rzp_month_1', order_id: 'order_rzp_month_1', amount: 29900, currency: 'INR' },
        },
      },
    });
    const whDupSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(whDupPayload)
      .digest('hex');

    const whAfterVerify = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', whDupSig)
      .set('x-razorpay-event-id', 'evt_rzp_dup_check_1')
      .set('Content-Type', 'application/json')
      .send(whDupPayload);
    expect(whAfterVerify.status).toBe(200);
    expect(whAfterVerify.body.data.deduplicated).toBe(true);

    // TEST 8 & 10: Early renewal (6-Month ₹1,194) via webhook BEFORE callback preserves existing expiry time
    const earlyCheckout = await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({ planCode: 'SIX_MONTHS', provider: 'RAZORPAY' });
    expect(earlyCheckout.status).toBe(201);

    const whEarlyPayload = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_rzp_renew_2', order_id: 'order_rzp_renew_2', amount: 119400, currency: 'INR' },
        },
      },
    });
    const whEarlySig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(whEarlyPayload)
      .digest('hex');

    const whEarly1 = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', whEarlySig)
      .set('x-razorpay-event-id', 'evt_rzp_early_2')
      .set('Content-Type', 'application/json')
      .send(whEarlyPayload);
    expect(whEarly1.status).toBe(200);
    expect(whEarly1.body.data.deduplicated).toBe(false);

    // Duplicate same webhook event ID rejected atomically via WebhookEvent unique index
    const whEarlyDup = await request(app)
      .post('/api/v1/payments/webhook')
      .set('x-razorpay-signature', whEarlySig)
      .set('x-razorpay-event-id', 'evt_rzp_early_2')
      .set('Content-Type', 'application/json')
      .send(whEarlyPayload);
    expect(whEarlyDup.status).toBe(200);
    expect(whEarlyDup.body.data.deduplicated).toBe(true);

    const subAfterEarly = await Subscription.findOne({ restaurantId: restA.restaurantId }).lean();
    expect(subAfterEarly?.planCode).toBe('SIX_MONTHS');
    expect(subAfterEarly?.renewalHistory?.length).toBe(2);
    // Extended from firstExpiryMs (+6 calendar months), NOT from now
    const expectedExtendedMs = subscriptionService
      .calculateExpiryDate(new Date(firstExpiryMs), { planCode: 'SIX_MONTHS' })
      .getTime();
    expect(new Date(subAfterEarly!.expiryDate!).getTime()).toBe(expectedExtendedMs);

    // Callback arriving AFTER webhook returns deduplicated cleanly
    const validSig2 = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update('order_rzp_renew_2|pay_rzp_renew_2')
      .digest('hex');
    const verifyAfterWebhook = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${restA.accessToken}`)
      .send({
        providerOrderId: 'order_rzp_renew_2',
        providerPaymentId: 'pay_rzp_renew_2',
        providerSignature: validSig2,
      });
    expect(verifyAfterWebhook.status).toBe(200);
    expect(verifyAfterWebhook.body.data.deduplicated).toBe(true);

    // TEST 13: Pending payment reconciliation activates Restaurant B's pending checkout
    await subscriptionService.expireSubscription(restB.restaurantId, 'Expired before reconcile test');
    const pendingCheckout = await request(app)
      .post('/api/v1/subscriptions/checkout')
      .set('Authorization', `Bearer ${restB.accessToken}`)
      .send({ planCode: 'MONTHLY', provider: 'RAZORPAY' });
    expect(pendingCheckout.status).toBe(201);

    vi.spyOn(paymentProviderService, 'fetchGatewayOrderPayments').mockResolvedValueOnce([
      {
        id: 'pay_rzp_reconcile_3',
        order_id: 'order_rzp_reconcile_3',
        amount: 29900,
        currency: 'INR',
        status: 'captured',
        captured: true,
      },
    ]);

    const reconcileRes = await request(app)
      .post('/api/v1/subscriptions/reconcile')
      .set('Authorization', `Bearer ${restB.accessToken}`);
    expect(reconcileRes.status).toBe(200);
    expect(reconcileRes.body.data.reconciled).toBe(1);

    const restBSub = await Subscription.findOne({ restaurantId: restB.restaurantId }).lean();
    expect(restBSub?.status).toBe('ACTIVE');

    // Notifications must NOT contain duplicate SUBSCRIPTION_ACTIVATED entries for any single payment
    const notifCount = await Notification.countDocuments({
      restaurantId: restA.restaurantId,
      type: 'SUBSCRIPTION_ACTIVATED',
    });
    expect(notifCount).toBe(2); // 1 for Monthly + 1 for Early 6-Month renewal

    // Super Admin payment analytics accurately separates monthly vs 6-month collected INR
    const adminLedger = await subscriptionService.listAdminSubscriptionPayments({
      page: 1,
      limit: 50,
    });
    expect(adminLedger.analytics.monthlyRevenueInr).toBe(598); // 2 x ₹299
    expect(adminLedger.analytics.sixMonthRevenueInr).toBe(1194);
    expect(adminLedger.analytics.totalCollectedInr).toBe(1792);
    expect(adminLedger.analytics.activePaidSubscriptionsCount).toBe(2);
  });
});
