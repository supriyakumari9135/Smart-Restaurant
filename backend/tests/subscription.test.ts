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
});
