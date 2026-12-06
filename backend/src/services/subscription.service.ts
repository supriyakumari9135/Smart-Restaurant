import crypto from 'crypto';
import mongoose, { ClientSession } from 'mongoose';
import { env } from '../config/env';
import { getRazorpayConfig } from '../config/razorpay.config';
import { HTTP_STATUS } from '../constants/httpStatus';
import { PlatformSettings } from '../models/platformSettings.model';
import { Restaurant } from '../models/restaurant.model';
import {
  ISubscription,
  SaasSubscriptionStatus,
  Subscription,
} from '../models/subscription.model';
import {
  ISubscriptionPayment,
  SubscriptionPayment,
} from '../models/subscriptionPayment.model';
import {
  ActivePaidPlanCode,
  ISubscriptionPlan,
  SubscriptionPlan,
  SubscriptionPlanCode,
} from '../models/subscriptionPlan.model';
import { User } from '../models/user.model';
import { WebhookEvent } from '../models/webhookEvent.model';
import { notificationsService } from '../modules/notifications/notifications.service';
import { AppError } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import { auditService } from './audit.service';
import { emailService } from './email.service';
import { menuCacheService } from './menuCache.service';
import { OnlinePaymentProvider, paymentProviderService } from './paymentProvider.service';

const REMINDER_STAGES = [
  {
    stage: '3_DAYS' as const,
    daysMin: 2,
    daysMax: 3,
    title: 'Subscription Expires in 3 Days',
    message:
      'Your Smart Restaurant OS subscription will expire in 3 days. Renew now to continue uninterrupted restaurant operations.',
  },
  {
    stage: '2_DAYS' as const,
    daysMin: 1,
    daysMax: 2,
    title: 'Subscription Expires in 2 Days',
    message:
      'Your subscription expires in 2 days. Please renew your plan to avoid interruption.',
  },
  {
    stage: '1_DAY' as const,
    daysMin: 0,
    daysMax: 1,
    title: 'Subscription Expires Tomorrow',
    message:
      'Your subscription expires tomorrow. Renew now to keep QR ordering, kitchen operations and restaurant management active.',
  },
  {
    stage: 'EXPIRY_DAY' as const,
    daysMin: -Infinity,
    daysMax: 0,
    title: 'Subscription Expired Today',
    message:
      'Your subscription has expired today. Renew your subscription to restore restaurant ordering and operations.',
  },
] as const;

type ReminderStageCode = (typeof REMINDER_STAGES)[number]['stage'];

function computeNextReminderDate(expiryDate: Date | undefined, now: Date): Date | undefined {
  if (!expiryDate || expiryDate.getTime() <= now.getTime()) {
    return undefined;
  }
  const daysLeft = getDaysRemaining(expiryDate, now);
  if (daysLeft > 3) return addDays(expiryDate, -3);
  if (daysLeft > 2) return addDays(expiryDate, -2);
  if (daysLeft > 1) return addDays(expiryDate, -1);
  return expiryDate;
}

export const DEFAULT_INR_PLANS = [
  {
    code: 'MONTHLY' as const,
    name: 'Monthly Plan',
    description:
      'Full access to all Smart Restaurant OS features for one restaurant, billed monthly.',
    amount: 299,
    amountPaise: 29900,
    effectiveMonthlyAmount: 299,
    effectiveMonthlyPaise: 29900,
    billingDurationMonths: 1,
    billingInterval: 'MONTHLY' as const,
    monthlyPrice: 299,
    yearlyPrice: 3588,
    currency: 'INR',
    isBestValue: false,
    limits: {
      maxStaffAccounts: 100000,
      maxTables: 100000,
      maxMenuItems: 100000,
      maxBranches: 100,
      maxMonthlyOrders: 1000000,
      analyticsEnabled: true,
      onlinePaymentsEnabled: true,
    },
    features: [
      'One restaurant · Monthly renewal',
      'QR Menu & Customer Ordering',
      'Kitchen Display System (KDS)',
      'Tables, Waiter & Service Requests',
      'Billing, Analytics & Unlimited Menu Items',
    ],
    isActive: true,
  },
  {
    code: 'SIX_MONTHS' as const,
    name: '6-Month Plan',
    description:
      'Best value for one restaurant — pay ₹1,194 upfront for 6 months (₹199/month) and save ₹600.',
    amount: 1194,
    amountPaise: 119400,
    effectiveMonthlyAmount: 199,
    effectiveMonthlyPaise: 19900,
    billingDurationMonths: 6,
    billingInterval: 'SIX_MONTHS' as const,
    monthlyPrice: 199,
    yearlyPrice: 1194,
    currency: 'INR',
    isBestValue: true,
    limits: {
      maxStaffAccounts: 100000,
      maxTables: 100000,
      maxMenuItems: 100000,
      maxBranches: 100,
      maxMonthlyOrders: 1000000,
      analyticsEnabled: true,
      onlinePaymentsEnabled: true,
    },
    features: [
      'One restaurant · Renews every 6 months',
      'Effective ₹199/month (₹1,194 upfront)',
      'Save ₹600 compared to 6 monthly payments',
      'All Smart Restaurant OS features included',
      'No table, staff or menu item limits',
    ],
    isActive: true,
  },
];

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function addMonths(date: Date, months: number): Date {
  const target = new Date(date.getTime());
  const originalDay = target.getUTCDate();
  target.setUTCMonth(target.getUTCMonth() + months);
  if (target.getUTCDate() < originalDay) {
    target.setUTCDate(0);
  }
  return target;
}

function getDaysRemaining(expiryDate: Date | undefined, now = new Date()): number {
  if (!expiryDate) return 0;
  const diffMs = expiryDate.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

function mapToRestaurantSubscriptionStatus(
  status: SaasSubscriptionStatus
): 'TRIALING' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'PAST_DUE' | 'CANCELLED' {
  if (status === 'GRACE_PERIOD') return 'EXPIRING';
  return status;
}

export function serializeSubscriptionPlan(plan: ISubscriptionPlan | Record<string, unknown>) {
  const p = plan as unknown as ISubscriptionPlan & { _id: mongoose.Types.ObjectId };
  const amount = p.amount ?? p.monthlyPrice ?? 0;
  const amountPaise = p.amountPaise ?? Math.round(amount * 100);
  const billingDurationMonths =
    p.billingDurationMonths ?? (p.code === 'SIX_MONTHS' ? 6 : p.code === 'MONTHLY' ? 1 : 0);
  const effectiveMonthlyAmount =
    p.effectiveMonthlyAmount ??
    (billingDurationMonths > 0 ? Math.round(amount / billingDurationMonths) : amount);
  const effectiveMonthlyPaise =
    p.effectiveMonthlyPaise ?? Math.round(effectiveMonthlyAmount * 100);

  return {
    id: p._id.toString(),
    code: p.code,
    name: p.name,
    description: p.description ?? '',
    amount,
    amountPaise,
    effectiveMonthlyAmount,
    effectiveMonthlyPaise,
    billingDurationMonths,
    billingInterval: p.billingInterval ?? (p.code === 'SIX_MONTHS' ? 'SIX_MONTHS' : 'MONTHLY'),
    monthlyPrice: p.monthlyPrice ?? effectiveMonthlyAmount,
    yearlyPrice: p.yearlyPrice ?? amount,
    currency: 'INR',
    isBestValue: Boolean(p.isBestValue || p.code === 'SIX_MONTHS'),
    features: p.features ?? [],
    isActive: Boolean(p.isActive),
  };
}

export function serializeSubscriptionPayment(doc: ISubscriptionPayment) {
  return {
    id: doc._id.toString(),
    restaurantId: doc.restaurantId.toString(),
    subscriptionId: doc.subscriptionId?.toString() ?? null,
    internalPaymentReference: doc.internalPaymentReference ?? null,
    planCode: doc.planCode,
    planName: doc.planName,
    billingDurationMonths: doc.billingDurationMonths,
    amount: doc.amount,
    amountPaise: doc.amountPaise,
    currency: doc.currency || 'INR',
    provider: doc.provider,
    providerOrderId: doc.providerOrderId ?? null,
    providerPaymentId: doc.providerPaymentId ?? null,
    razorpayOrderId: doc.provider === 'RAZORPAY' ? (doc.providerOrderId ?? null) : null,
    razorpayPaymentId: doc.provider === 'RAZORPAY' ? (doc.providerPaymentId ?? null) : null,
    status: doc.status,
    verificationStatus: doc.verificationStatus ?? 'UNVERIFIED',
    failureReason: doc.failureReason ?? null,
    paidAt: doc.paidAt ?? null,
    lastReconciledAt: doc.lastReconciledAt ?? null,
    reconciliationAttempts: doc.reconciliationAttempts ?? 0,
    notes: doc.notes ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const subscriptionService = {
  async getOrCreatePlatformSettings() {
    return PlatformSettings.findOneAndUpdate(
      { key: 'GLOBAL' },
      {
        $setOnInsert: {
          key: 'GLOBAL',
          freeTrialEnabled: true,
          defaultTrialDays: 14,
          expiringSoonDays: 5,
          gracePeriodDays: 7,
          maintenanceMode: false,
          supportEmail: 'support@smartrestaurantos.local',
          allowSelfServiceRegistration: true,
        },
      },
      { upsert: true, new: true }
    );
  },

  async ensureInrPlans(): Promise<ISubscriptionPlan[]> {
    for (const plan of DEFAULT_INR_PLANS) {
      await SubscriptionPlan.findOneAndUpdate(
        { code: plan.code },
        {
          $setOnInsert: plan,
        },
        { upsert: true, new: true }
      );
    }

    // Safely migrate legacy plans (USD / old quota tiers) by deactivating them without deleting historical records
    await SubscriptionPlan.updateMany(
      { code: { $nin: ['MONTHLY', 'SIX_MONTHS'] }, isActive: true },
      { $set: { isActive: false } }
    );

    return SubscriptionPlan.find({ code: { $in: ['MONTHLY', 'SIX_MONTHS'] } })
      .sort({ billingDurationMonths: 1 })
      .exec();
  },

  async getPlanComparison() {
    const plans = await this.ensureInrPlans();
    const monthly = plans.find((p) => p.code === 'MONTHLY');
    const sixMonths = plans.find((p) => p.code === 'SIX_MONTHS');
    const monthlyPrice = monthly?.amount ?? 299;
    const sixMonthMonthlyTotal = monthlyPrice * 6;
    const sixMonthPrice = sixMonths?.amount ?? 1194;
    const savings = Math.max(0, sixMonthMonthlyTotal - sixMonthPrice);
    return {
      currency: 'INR',
      monthlyPrice,
      monthlyPaise: monthly?.amountPaise ?? monthlyPrice * 100,
      sixMonthMonthlyTotal,
      sixMonthPrice,
      sixMonthPaise: sixMonths?.amountPaise ?? sixMonthPrice * 100,
      sixMonthEffectiveMonthly: sixMonths?.effectiveMonthlyAmount ?? 199,
      savings,
      savingsPaise: savings * 100,
    };
  },

  async getFreeTrialConfig() {
    const settings = await this.getOrCreatePlatformSettings();
    const now = new Date();
    const soonDate = addDays(now, 5);

    const [activeTrialCount, expiringSoonTrialCount, expiredTrialCount] = await Promise.all([
      Subscription.countDocuments({
        status: 'TRIALING',
        $or: [{ trialEndDate: { $gte: now } }, { expiryDate: { $gte: now } }],
      }),
      Subscription.countDocuments({
        status: 'TRIALING',
        $or: [
          { trialEndDate: { $gte: now, $lte: soonDate } },
          { expiryDate: { $gte: now, $lte: soonDate } },
        ],
      }),
      Subscription.countDocuments({
        planCode: 'TRIAL',
        status: 'EXPIRED',
      }),
    ]);

    return {
      enabled: settings.freeTrialEnabled ?? true,
      durationDays: settings.defaultTrialDays ?? 14,
      activeTrialCount,
      expiringSoonTrialCount,
      expiredTrialCount,
      updatedAt: settings.updatedAt,
    };
  },

  async updateFreeTrialConfig(params: {
    enabled?: boolean;
    durationDays?: number;
    actorUserId: string;
  }) {
    const settings = await this.getOrCreatePlatformSettings();
    const previous = {
      enabled: settings.freeTrialEnabled ?? true,
      durationDays: settings.defaultTrialDays,
    };

    if (params.enabled !== undefined) settings.freeTrialEnabled = params.enabled;
    if (params.durationDays !== undefined) settings.defaultTrialDays = params.durationDays;
    settings.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await settings.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      action: 'admin.free_trial_config_updated',
      targetType: 'PlatformSettings',
      targetId: settings._id,
      metadata: {
        previous,
        updated: {
          enabled: settings.freeTrialEnabled,
          durationDays: settings.defaultTrialDays,
        },
      },
    });

    return this.getFreeTrialConfig();
  },

  calculateExpiryDate(
    startDate: Date,
    options: { planCode: SubscriptionPlanCode; trialDays?: number }
  ): Date {
    if (options.planCode === 'TRIAL') {
      return addDays(startDate, Math.max(1, options.trialDays ?? 14));
    }
    if (options.planCode === 'SIX_MONTHS') {
      return addMonths(startDate, 6);
    }
    return addMonths(startDate, 1);
  },

  calculateRemainingDays(expiryDate?: Date | null, now = new Date()): number {
    if (!expiryDate) return 0;
    return getDaysRemaining(expiryDate, now);
  },

  async isRestaurantEligibleForFreeTrial(
    restaurantId: mongoose.Types.ObjectId | string,
    session?: ClientSession
  ): Promise<boolean> {
    const restObjId =
      typeof restaurantId === 'string' ? new mongoose.Types.ObjectId(restaurantId) : restaurantId;

    const existingForRestaurant = await Subscription.findOne({ restaurantId: restObjId })
      .session(session ?? null)
      .select('_id')
      .lean();
    if (existingForRestaurant) {
      return false;
    }

    const restaurant = await Restaurant.findById(restObjId)
      .session(session ?? null)
      .select('ownerId')
      .lean();
    if (!restaurant?.ownerId) {
      return true;
    }

    const ownerRestaurantIds = await Restaurant.find({ ownerId: restaurant.ownerId })
      .session(session ?? null)
      .distinct('_id');

    if (ownerRestaurantIds.length === 0) {
      return true;
    }

    const priorSubscriptionCount = await Subscription.countDocuments({
      restaurantId: { $in: ownerRestaurantIds },
    }).session(session ?? null);

    return priorSubscriptionCount === 0;
  },

  async assignFreeTrial(
    restaurantId: mongoose.Types.ObjectId | string,
    session?: ClientSession
  ) {
    return this.assignInitialSubscriptionOnRegistration(restaurantId, session);
  },

  async assignInitialSubscriptionOnRegistration(
    restaurantId: mongoose.Types.ObjectId | string,
    session?: ClientSession
  ) {
    const restObjectId =
      typeof restaurantId === 'string' ? new mongoose.Types.ObjectId(restaurantId) : restaurantId;
    const settings = await this.getOrCreatePlatformSettings();
    const now = new Date();
    const trialEnabled = settings.freeTrialEnabled ?? true;
    const eligibleForTrial = trialEnabled
      ? await this.isRestaurantEligibleForFreeTrial(restObjectId, session)
      : false;

    if (trialEnabled && eligibleForTrial) {
      const trialDays = Math.max(1, settings.defaultTrialDays || 14);
      const trialEndDate = this.calculateExpiryDate(now, { planCode: 'TRIAL', trialDays });
      const billingPeriodKey = `trial:${now.toISOString()}`;
      const [sub] = await Subscription.create(
        [
          {
            restaurantId: restObjectId,
            planCode: 'TRIAL',
            planName: `Free Trial (${trialDays} Days)`,
            amount: 0,
            amountPaise: 0,
            currency: 'INR',
            billingDurationMonths: 0,
            billingCycle: 'TRIAL',
            status: 'TRIALING',
            startDate: now,
            activatedAt: now,
            expiryDate: trialEndDate,
            endDate: trialEndDate,
            trialStartDate: now,
            trialEndDate,
            paymentStatus: 'SUCCESS',
            billingPeriodKey,
            sentReminderKeys: [],
            nextReminderDate: computeNextReminderDate(trialEndDate, now),
            autoRenew: false,
            notes: `Auto-assigned ${trialDays}-day free trial on registration.`,
          },
        ],
        session ? { session } : undefined
      );

      await Restaurant.findByIdAndUpdate(
        restObjectId,
        {
          $set: {
            subscription: {
              plan: 'TRIAL',
              status: 'TRIALING',
              startDate: now,
              expiryDate: trialEndDate,
            },
          },
        },
        session ? { session } : undefined
      );

      if (!session) {
        await notificationsService.create({
          restaurantId: restObjectId.toString(),
          targetRoles: ['OWNER'],
          type: 'SUBSCRIPTION_TRIAL_ACTIVATED',
          title: `Free Trial Activated (${trialDays} Days)`,
          message: `Your ${trialDays}-day Smart Restaurant OS free trial is active until ${trialEndDate.toISOString().slice(0, 10)}.`,
          targetType: 'Subscription',
          targetId: sub._id.toString(),
          deduplicationKey: `${sub._id.toString()}:TRIAL_ACTIVATED:${billingPeriodKey}`,
        });
      }

      menuCacheService.invalidateRestaurant(restObjectId.toString());
      return sub;
    }

    // Free trials disabled or owner already used trial -> require paid subscription before operations
    const [sub] = await Subscription.create(
      [
        {
          restaurantId: restObjectId,
          planCode: 'MONTHLY',
          planName: 'Subscription Required',
          amount: 0,
          amountPaise: 0,
          currency: 'INR',
          billingDurationMonths: 1,
          billingCycle: 'MONTHLY',
          status: 'EXPIRED',
          startDate: now,
          expiryDate: now,
          endDate: now,
          paymentStatus: 'PENDING',
          billingPeriodKey: `pending:${now.toISOString()}`,
          sentReminderKeys: [],
          autoRenew: false,
          notes: trialEnabled
            ? 'Free trial already used by owner account; paid Monthly or 6-Month plan required.'
            : 'Free trials disabled; owner must subscribe to Monthly or 6-Month plan.',
        },
      ],
      session ? { session } : undefined
    );

    await Restaurant.findByIdAndUpdate(
      restObjectId,
      {
        $set: {
          subscription: {
            plan: 'NONE',
            status: 'EXPIRED',
            startDate: now,
            expiryDate: now,
          },
        },
      },
      session ? { session } : undefined
    );

    menuCacheService.invalidateRestaurant(restObjectId.toString());
    return sub;
  },

  async sendExpiryRemindersForSubscription(
    subscription: ISubscription,
    now = new Date()
  ): Promise<ReminderStageCode | null> {
    if (subscription.status === 'CANCELLED' || subscription.status === 'PAST_DUE') {
      return null;
    }

    const expiryDate =
      subscription.status === 'TRIALING'
        ? subscription.trialEndDate ?? subscription.expiryDate ?? subscription.endDate
        : subscription.expiryDate ?? subscription.endDate;

    if (!expiryDate) return null;

    // Do not send expiry-day warning for unactivated placeholder when trials were disabled at signup
    if (subscription.planCode !== 'TRIAL' && !subscription.activatedAt && subscription.amount === 0) {
      return null;
    }

    const diffMs = expiryDate.getTime() - now.getTime();
    const exactDaysLeft = diffMs / (24 * 60 * 60 * 1000);

    let matchedStage: (typeof REMINDER_STAGES)[number] | null = null;
    if (diffMs <= 0) {
      matchedStage = REMINDER_STAGES[3]; // EXPIRY_DAY
    } else if (exactDaysLeft <= 1) {
      matchedStage = REMINDER_STAGES[2]; // 1_DAY
    } else if (exactDaysLeft <= 2) {
      matchedStage = REMINDER_STAGES[1]; // 2_DAYS
    } else if (exactDaysLeft <= 3) {
      matchedStage = REMINDER_STAGES[0]; // 3_DAYS
    }

    if (!matchedStage) {
      return null;
    }

    const periodKey =
      subscription.billingPeriodKey ||
      `${subscription.planCode}:${subscription.startDate?.toISOString() ?? 'init'}`;
    const dedupKey = `${subscription._id.toString()}:${matchedStage.stage}:${periodKey}`;

    if (subscription.sentReminderKeys?.includes(dedupKey)) {
      return null;
    }

    const claimed = await Subscription.findOneAndUpdate(
      { _id: subscription._id, sentReminderKeys: { $ne: dedupKey } },
      {
        $addToSet: { sentReminderKeys: dedupKey },
        $set: {
          lastReminderSentAt: now,
          nextReminderDate: computeNextReminderDate(expiryDate, now),
          ...(matchedStage.stage === 'EXPIRY_DAY' ? { expiryNotifiedAt: now } : {}),
        },
      },
      { new: true }
    );

    if (!claimed) {
      return null;
    }

    subscription.sentReminderKeys = claimed.sentReminderKeys;
    subscription.lastReminderSentAt = claimed.lastReminderSentAt;
    subscription.nextReminderDate = claimed.nextReminderDate;
    subscription.expiryNotifiedAt = claimed.expiryNotifiedAt;

    await notificationsService.create({
      restaurantId: subscription.restaurantId.toString(),
      targetRoles: ['OWNER'],
      type:
        matchedStage.stage === 'EXPIRY_DAY'
          ? 'SUBSCRIPTION_EXPIRED'
          : 'SUBSCRIPTION_EXPIRING_REMINDER',
      title: matchedStage.title,
      message: matchedStage.message,
      targetType: 'Subscription',
      targetId: subscription._id.toString(),
      deduplicationKey: dedupKey,
    });

    return matchedStage.stage;
  },

  async sendExpiryReminders(now = new Date()) {
    const windowEnd = addDays(now, 3);
    const candidates = await Subscription.find({
      status: { $in: ['TRIALING', 'ACTIVE', 'EXPIRING'] },
      $or: [
        { expiryDate: { $lte: windowEnd } },
        { endDate: { $lte: windowEnd } },
        { trialEndDate: { $lte: windowEnd } },
      ],
    })
      .limit(500)
      .exec();

    let remindersSent = 0;
    for (const sub of candidates) {
      const synced = await this.syncSubscriptionLifecycle(sub, now);
      const sentStage = synced.sentReminderKeys?.length
        ? synced.sentReminderKeys[synced.sentReminderKeys.length - 1]
        : null;
      if (sentStage && synced.lastReminderSentAt?.getTime() === now.getTime()) {
        remindersSent += 1;
      }
    }
    return { scanned: candidates.length, remindersSent };
  },

  async runLifecycleAndReminderJob(now = new Date()) {
    const candidates = await Subscription.find({
      status: { $in: ['TRIALING', 'ACTIVE', 'EXPIRING'] },
    })
      .limit(500)
      .exec();

    let expiredCount = 0;
    let remindersSent = 0;

    for (const sub of candidates) {
      const previousStatus = sub.status;
      const synced = await this.syncSubscriptionLifecycle(sub, now);
      if (previousStatus !== 'EXPIRED' && synced.status === 'EXPIRED') {
        expiredCount += 1;
      }
      if (synced.lastReminderSentAt && synced.lastReminderSentAt.getTime() === now.getTime()) {
        remindersSent += 1;
      }
    }

    return {
      processed: candidates.length,
      expiredCount,
      remindersSent,
      ranAt: now.toISOString(),
    };
  },

  async syncSubscriptionLifecycle(
    subscription: ISubscription,
    now = new Date()
  ): Promise<ISubscription> {
    const settings = await this.getOrCreatePlatformSettings();
    const expiringSoonDays = Math.min(settings.expiringSoonDays ?? 5, 5);
    const expiryDate =
      subscription.status === 'TRIALING'
        ? subscription.trialEndDate ?? subscription.expiryDate ?? subscription.endDate
        : subscription.expiryDate ?? subscription.endDate;

    let nextStatus = subscription.status;

    if (subscription.status === 'TRIALING' && expiryDate) {
      if (expiryDate.getTime() <= now.getTime()) {
        nextStatus = 'EXPIRED';
      }
    } else if (
      (subscription.status === 'ACTIVE' || subscription.status === 'EXPIRING') &&
      expiryDate
    ) {
      if (expiryDate.getTime() <= now.getTime()) {
        nextStatus = 'EXPIRED';
      } else if (expiryDate.getTime() <= addDays(now, expiringSoonDays).getTime()) {
        nextStatus = 'EXPIRING';
      } else {
        nextStatus = 'ACTIVE';
      }
    }

    const nextReminder = computeNextReminderDate(expiryDate, now);
    const statusChanged = nextStatus !== subscription.status;

    if (statusChanged) {
      subscription.status = nextStatus;
      subscription.nextReminderDate = nextReminder;
      await subscription.save();

      await Restaurant.findByIdAndUpdate(subscription.restaurantId, {
        $set: {
          'subscription.status': mapToRestaurantSubscriptionStatus(nextStatus),
          'subscription.expiryDate': expiryDate,
        },
      });
      menuCacheService.invalidateRestaurant(subscription.restaurantId.toString());
    }

    await this.sendExpiryRemindersForSubscription(subscription, now);

    return subscription;
  },

  async getOrInitRestaurantSubscription(restaurantId: string): Promise<ISubscription> {
    await this.ensureInrPlans();
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    let sub = await Subscription.findOne({ restaurantId: restObjectId }).exec();
    if (!sub) {
      sub = await this.assignInitialSubscriptionOnRegistration(restObjectId);
    }
    return this.syncSubscriptionLifecycle(sub);
  },

  async getRestaurantSubscription(restaurantId: string) {
    return this.getOrInitRestaurantSubscription(restaurantId);
  },

  async getSubscriptionStatus(restaurantId: string) {
    const sub = await this.getOrInitRestaurantSubscription(restaurantId);
    const now = new Date();
    const expiryDate = sub.expiryDate ?? sub.endDate ?? sub.trialEndDate;
    const daysRemaining = this.calculateRemainingDays(expiryDate, now);
    const isAllowed =
      sub.status === 'TRIALING' ||
      sub.status === 'ACTIVE' ||
      sub.status === 'EXPIRING' ||
      sub.status === 'GRACE_PERIOD';

    return {
      status: sub.status,
      planCode: sub.planCode,
      planName: sub.planName,
      expiryDate: expiryDate ?? null,
      daysRemaining,
      isAllowed,
      isExpired: !isAllowed,
      paymentStatus: sub.paymentStatus,
    };
  },

  async checkSubscriptionAccess(restaurantId: string) {
    const statusInfo = await this.getSubscriptionStatus(restaurantId);
    if (statusInfo.isAllowed) {
      return {
        allowed: true as const,
        ...statusInfo,
      };
    }

    const message =
      statusInfo.status === 'CANCELLED'
        ? 'Restaurant subscription has been cancelled. Renew your plan to resume ordering and operations.'
        : statusInfo.status === 'PAST_DUE'
          ? 'Restaurant subscription payment is past due. Complete payment to restore operations.'
          : 'Your Smart Restaurant OS subscription or free trial has expired. Subscribe to Monthly (₹299) or 6-Month (₹1,194) plan to resume ordering and operations.';

    return {
      allowed: false as const,
      code: 'SUBSCRIPTION_EXPIRED',
      message,
      ...statusInfo,
    };
  },

  async assertSubscriptionAccess(restaurantId: string): Promise<void> {
    const access = await this.checkSubscriptionAccess(restaurantId);
    if (!access.allowed) {
      throw new AppError(access.message, HTTP_STATUS.FORBIDDEN, access.code);
    }
  },

  async expireSubscription(restaurantId: string, reason = 'Subscription expired') {
    const restObjId = new mongoose.Types.ObjectId(restaurantId);
    const sub = await this.getOrInitRestaurantSubscription(restaurantId);
    const now = new Date();

    sub.status = 'EXPIRED';
    sub.expiryDate = sub.expiryDate && sub.expiryDate.getTime() < now.getTime() ? sub.expiryDate : now;
    sub.endDate = sub.expiryDate;
    sub.notes = reason;
    await sub.save();

    await Restaurant.findByIdAndUpdate(restObjId, {
      $set: {
        'subscription.status': 'EXPIRED',
        'subscription.expiryDate': sub.expiryDate,
      },
    });
    menuCacheService.invalidateRestaurant(restaurantId);
    await this.sendExpiryRemindersForSubscription(sub, now);
    return sub;
  },

  async getRestaurantSubscriptionSummary(restaurantId: string) {
    const [plans, comparison, trialConfig, sub, payments] = await Promise.all([
      this.ensureInrPlans(),
      this.getPlanComparison(),
      this.getFreeTrialConfig(),
      this.getOrInitRestaurantSubscription(restaurantId),
      SubscriptionPayment.find({ restaurantId: new mongoose.Types.ObjectId(restaurantId) })
        .sort({ createdAt: -1 })
        .limit(25)
        .exec(),
    ]);

    const now = new Date();
    const effectiveExpiry = sub.expiryDate ?? sub.endDate ?? sub.trialEndDate;
    const trialRemainingDays =
      sub.status === 'TRIALING' ? getDaysRemaining(sub.trialEndDate ?? effectiveExpiry, now) : 0;
    const daysRemaining = getDaysRemaining(effectiveExpiry, now);

    let bannerMessage: string | null = null;
    if (sub.status === 'TRIALING') {
      bannerMessage = 'Your free trial is active. Choose a subscription plan whenever you are ready.';
    } else if (sub.status === 'EXPIRED' && sub.planCode === 'TRIAL') {
      bannerMessage = 'Your free trial has ended. Subscribe to continue using the platform.';
    } else if (sub.status === 'EXPIRED') {
      bannerMessage = 'Your subscription has ended. Subscribe or renew to continue using all features.';
    } else if (sub.status === 'CANCELLED') {
      bannerMessage = 'Your subscription has ended. Subscribe to a plan to restore ordering and restaurant operations.';
    } else if (sub.status === 'EXPIRING') {
      bannerMessage = `Your subscription expires in ${daysRemaining} day(s). Renew early to avoid interruption.`;
    }

    return {
      subscription: {
        id: sub._id.toString(),
        restaurantId: sub.restaurantId.toString(),
        planCode: sub.planCode,
        planName: sub.planName,
        amount: sub.amount,
        amountPaise: sub.amountPaise,
        currency: 'INR',
        billingDurationMonths: sub.billingDurationMonths,
        billingCycle: sub.billingCycle,
        status: sub.status,
        startDate: sub.startDate,
        expiryDate: effectiveExpiry ?? null,
        nextRenewalDate:
          sub.status === 'ACTIVE' || sub.status === 'EXPIRING' ? (effectiveExpiry ?? null) : null,
        trialStartDate: sub.trialStartDate ?? null,
        trialEndDate: sub.trialEndDate ?? null,
        trialRemainingDays,
        daysRemaining,
        paymentReference: sub.paymentReference ?? null,
        lastPaymentAmount: sub.lastPaymentAmount ?? null,
        lastPaymentDate: sub.lastPaymentDate ?? null,
        renewalHistory: [...(sub.renewalHistory ?? [])].slice(-15).reverse(),
        autoRenew: Boolean(sub.autoRenew),
        notes: sub.notes ?? null,
      },
      plans: plans.map(serializeSubscriptionPlan),
      comparison,
      freeTrialConfig: {
        enabled: trialConfig.enabled,
        durationDays: trialConfig.durationDays,
      },
      bannerMessage,
      paymentHistory: payments.map(serializeSubscriptionPayment),
      paymentGatewayStatus: paymentProviderService.getGatewayConfigurationStatus(),
    };
  },

  async createSubscriptionCheckoutOrder(params: {
    restaurantId: string;
    planCode: ActivePaidPlanCode;
    provider?: OnlinePaymentProvider;
    actorUserId: string;
    idempotencyKey?: string;
  }) {
    const provider: OnlinePaymentProvider = params.provider ?? 'RAZORPAY';
    if (provider === 'CASHFREE') {
      throw new AppError(
        'Cashfree payment gateway is inactive. Please pay via Razorpay.',
        HTTP_STATUS.BAD_REQUEST,
        'PAYMENT_PROVIDER_INACTIVE'
      );
    }

    await this.ensureInrPlans();
    const plan = await SubscriptionPlan.findOne({
      code: params.planCode,
      isActive: true,
    }).exec();

    if (!plan) {
      throw new AppError('Subscription plan not found', HTTP_STATUS.NOT_FOUND, 'PLAN_NOT_FOUND');
    }

    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const [restaurant, subscription] = await Promise.all([
      Restaurant.findById(restObjectId).lean(),
      this.getOrInitRestaurantSubscription(params.restaurantId),
    ]);

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const amountPaise = plan.amountPaise || Math.round(plan.amount * 100);
    const amountInr = plan.amount;
    const idempotencyKey =
      params.idempotencyKey?.trim() ||
      `sub-${params.restaurantId}-${plan.code}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const existingIdempotent = await SubscriptionPayment.findOne({
      restaurantId: restObjectId,
      idempotencyKey,
    }).exec();

    if (existingIdempotent) {
      return {
        payment: serializeSubscriptionPayment(existingIdempotent),
        gatewayOrder: {
          provider: existingIdempotent.provider,
          providerOrderId: existingIdempotent.providerOrderId,
          keyIdOrAppId: getRazorpayConfig().keyId,
          amountMinor: existingIdempotent.amountPaise,
          currency: 'INR',
        },
      };
    }

    // Prevent unlimited rapid duplicate pending checkout orders
    const recentPendingCount = await SubscriptionPayment.countDocuments({
      restaurantId: restObjectId,
      status: 'PENDING',
      createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) },
    });
    if (recentPendingCount >= 5) {
      throw new AppError(
        'Too many pending checkout attempts. Please complete an open checkout or wait a few minutes.',
        HTTP_STATUS.TOO_MANY_REQUESTS,
        'CHECKOUT_RATE_LIMITED'
      );
    }

    const internalPaymentReference = `SRO-SUB-${Date.now()}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;
    const receipt = internalPaymentReference.slice(0, 40);

    const gatewayOrder = await paymentProviderService.createGatewayOrder({
      provider,
      amountMinor: amountPaise,
      currency: 'INR',
      receipt,
      notes: {
        type: 'SAAS_SUBSCRIPTION',
        restaurantId: params.restaurantId,
        subscriptionId: subscription._id.toString(),
        planCode: plan.code,
        internalPaymentReference,
      },
    });

    const payment = await SubscriptionPayment.create({
      restaurantId: restObjectId,
      subscriptionId: subscription._id,
      internalPaymentReference,
      planCode: plan.code,
      planName: plan.name,
      billingDurationMonths: plan.billingDurationMonths,
      amount: amountInr,
      amountPaise,
      currency: 'INR',
      provider,
      providerOrderId: gatewayOrder.providerOrderId,
      status: 'PENDING',
      verificationStatus: 'UNVERIFIED',
      idempotencyKey,
      createdBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    return {
      payment: serializeSubscriptionPayment(payment),
      gatewayOrder,
    };
  },

  async applyVerifiedPaidActivation(params: {
    payment: ISubscriptionPayment;
    providerPaymentId: string;
    providerSignature?: string;
    webhookEventId?: string;
    actorUserId?: string;
    activationSource?: 'CHECKOUT_VERIFY' | 'WEBHOOK' | 'RECONCILIATION' | 'ADMIN';
  }) {
    const source = params.activationSource ?? (params.webhookEventId ? 'WEBHOOK' : 'CHECKOUT_VERIFY');
    const result = await runInTransaction(async (dbSession) => {
      const payment = await SubscriptionPayment.findById(params.payment._id).session(dbSession);
      if (!payment) {
        throw new AppError('Subscription payment not found', HTTP_STATUS.NOT_FOUND, 'PAYMENT_NOT_FOUND');
      }

      if (
        params.webhookEventId &&
        payment.processedWebhookEventIds.includes(params.webhookEventId)
      ) {
        const sub = await Subscription.findOne({ restaurantId: payment.restaurantId }).session(dbSession);
        return { payment, subscription: sub, deduplicated: true };
      }

      if (payment.status === 'PAID') {
        if (params.webhookEventId) {
          payment.processedWebhookEventIds.push(params.webhookEventId);
          await payment.save({ session: dbSession });
        }
        const sub = await Subscription.findOne({ restaurantId: payment.restaurantId }).session(dbSession);
        return { payment, subscription: sub, deduplicated: true };
      }

      const plan = await SubscriptionPlan.findOne({ code: payment.planCode }).session(dbSession);
      if (!plan) {
        throw new AppError('Subscription plan not found', HTTP_STATUS.NOT_FOUND, 'PLAN_NOT_FOUND');
      }

      payment.status = 'PAID';
      payment.verificationStatus = source === 'RECONCILIATION' ? 'RECONCILED' : 'VERIFIED';
      payment.providerPaymentId = params.providerPaymentId;
      if (params.providerSignature) payment.providerSignature = params.providerSignature;
      payment.paidAt = new Date();
      if (source === 'RECONCILIATION') {
        payment.lastReconciledAt = new Date();
      }
      if (params.webhookEventId) {
        payment.processedWebhookEventIds.push(params.webhookEventId);
      }
      await payment.save({ session: dbSession });

      const now = new Date();
      let sub = await Subscription.findOne({ restaurantId: payment.restaurantId }).session(dbSession);
      const currentExpiry = sub?.expiryDate ?? sub?.endDate;
      const isActiveRenewal =
        sub &&
        (sub.status === 'ACTIVE' || sub.status === 'EXPIRING') &&
        currentExpiry &&
        currentExpiry.getTime() > now.getTime();

      const startDate = isActiveRenewal && sub ? sub.startDate : now;
      const baseForExpiry = isActiveRenewal ? currentExpiry! : now;
      const newExpiry = this.calculateExpiryDate(baseForExpiry, {
        planCode: plan.code,
      });
      const periodKey = `paid:${payment._id.toString()}:${newExpiry.toISOString()}`;

      sub = await Subscription.findOneAndUpdate(
        { restaurantId: payment.restaurantId },
        {
          $set: {
            planId: plan._id,
            planCode: plan.code,
            planName: plan.name,
            amount: plan.amount,
            amountPaise: plan.amountPaise,
            currency: 'INR',
            billingDurationMonths: plan.billingDurationMonths,
            billingCycle: plan.billingInterval,
            status: 'ACTIVE',
            startDate,
            activatedAt: now,
            expiryDate: newExpiry,
            endDate: newExpiry,
            paymentReference: params.providerPaymentId,
            paymentStatus: 'SUCCESS',
            lastPaymentId: payment._id,
            lastPaymentAmount: payment.amount,
            lastPaymentDate: payment.paidAt ?? now,
            billingPeriodKey: periodKey,
            sentReminderKeys: [],
            nextReminderDate: computeNextReminderDate(newExpiry, now),
            cancelledAt: undefined,
            cancellationReason: undefined,
            expiryNotifiedAt: undefined,
          },
          $push: {
            renewalHistory: {
              paymentId: payment._id,
              internalPaymentReference: payment.internalPaymentReference,
              provider: payment.provider,
              providerOrderId: payment.providerOrderId,
              providerPaymentId: params.providerPaymentId,
              planCode: plan.code,
              planName: plan.name,
              amount: payment.amount,
              currency: 'INR',
              startDate,
              expiryDate: newExpiry,
              activatedAt: now,
              source,
            },
          },
        },
        { upsert: true, new: true, session: dbSession }
      );

      if (!sub) {
        throw new AppError(
          'Failed to activate restaurant subscription',
          HTTP_STATUS.INTERNAL_SERVER_ERROR,
          'SUBSCRIPTION_ACTIVATION_FAILED'
        );
      }

      await Restaurant.findByIdAndUpdate(
        payment.restaurantId,
        {
          $set: {
            subscription: {
              plan: plan.code,
              status: 'ACTIVE',
              startDate,
              expiryDate: newExpiry,
            },
          },
        },
        { session: dbSession }
      );

      return { payment, subscription: sub, deduplicated: false };
    });

    if (!result.deduplicated) {
      menuCacheService.invalidateRestaurant(result.payment.restaurantId.toString());
      const expiryFormatted = result.subscription?.expiryDate
        ? new Date(result.subscription.expiryDate).toLocaleDateString('en-IN')
        : 'updated';
      const refText = result.payment.internalPaymentReference || result.payment.providerPaymentId || result.payment._id.toString();
      const paidDateStr = (result.payment.paidAt ?? new Date()).toLocaleDateString('en-IN');

      await notificationsService.create({
        restaurantId: result.payment.restaurantId.toString(),
        targetRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN'],
        type: 'SUBSCRIPTION_ACTIVATED',
        title: `${result.payment.planName} Activated`,
        message: `Your Smart Restaurant OS ${result.payment.planName} payment of ₹${result.payment.amount} (${refText}) on ${paidDateStr} was successful. Active until ${expiryFormatted}.`,
        targetType: 'Subscription',
        targetId: result.subscription?._id.toString(),
        deduplicationKey: `paid-act:${result.payment._id.toString()}`,
      });

      if (env.EMAIL.PROVIDER === 'smtp') {
        try {
          const rest = await Restaurant.findById(result.payment.restaurantId).select('ownerId name').lean();
          const owner = rest?.ownerId ? await User.findById(rest.ownerId).select('email name').lean() : null;
          if (owner?.email) {
            await emailService.sendAccountStatusNotification({
              to: owner.email,
              name: owner.name || 'Restaurant Owner',
              subject: `Subscription Activated: ${result.payment.planName}`,
              statusMessage: `Payment of ₹${result.payment.amount} (${refText}) succeeded for ${rest?.name || 'your restaurant'}. Active until ${expiryFormatted}.`,
            });
          }
        } catch {
          // Non-blocking transactional email dispatch
        }
      }

      await auditService.record({
        actorUserId: params.actorUserId ?? result.payment.createdBy?.toString(),
        restaurantId: result.payment.restaurantId,
        action: 'subscription.payment_verified_activated',
        targetType: 'SubscriptionPayment',
        targetId: result.payment._id,
        metadata: {
          planCode: result.payment.planCode,
          amount: result.payment.amount,
          amountPaise: result.payment.amountPaise,
          currency: 'INR',
          provider: result.payment.provider,
          providerPaymentId: params.providerPaymentId,
          internalPaymentReference: result.payment.internalPaymentReference,
          source,
        },
      });
    }

    return result;
  },

  async verifySubscriptionPayment(params: {
    restaurantId: string;
    provider?: OnlinePaymentProvider;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
    actorUserId: string;
  }) {
    const provider: OnlinePaymentProvider = params.provider ?? 'RAZORPAY';
    if (provider === 'CASHFREE') {
      throw new AppError(
        'Cashfree payment gateway is inactive. Razorpay is required.',
        HTTP_STATUS.BAD_REQUEST,
        'PAYMENT_PROVIDER_INACTIVE'
      );
    }

    const payment = await SubscriptionPayment.findOne({
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
      providerOrderId: params.providerOrderId,
      provider,
    }).exec();

    if (!payment) {
      throw new AppError(
        'Subscription payment order not found for this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'PAYMENT_NOT_FOUND'
      );
    }

    if (payment.status === 'PAID') {
      const sub = await Subscription.findOne({ restaurantId: payment.restaurantId });
      return {
        deduplicated: true,
        payment: serializeSubscriptionPayment(payment),
        subscription: sub,
      };
    }

    const isValid = paymentProviderService.verifyClientSignature({
      provider,
      providerOrderId: params.providerOrderId,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
    });

    if (!isValid) {
      await this.handleFailedPayment({
        payment,
        reason: 'Signature verification failed',
        actorUserId: params.actorUserId,
      });
      throw new AppError(
        'Invalid payment signature. Subscription was not activated.',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    if (paymentProviderService.isConfigured('RAZORPAY')) {
      const gwPayment = await paymentProviderService.fetchGatewayPayment(params.providerPaymentId);

      if (gwPayment.order_id && gwPayment.order_id !== params.providerOrderId) {
        await this.handleFailedPayment({
          payment,
          reason: 'Razorpay payment order ID mismatch',
          actorUserId: params.actorUserId,
        });
        throw new AppError(
          'Payment order mismatch detected during server verification.',
          HTTP_STATUS.BAD_REQUEST,
          'PAYMENT_ORDER_MISMATCH'
        );
      }

      if (gwPayment.currency !== 'INR' || Number(gwPayment.amount) !== payment.amountPaise) {
        await this.handleFailedPayment({
          payment,
          reason: `Payment amount/currency mismatch (expected ₹${payment.amount} INR)`,
          actorUserId: params.actorUserId,
        });
        throw new AppError(
          'Verified payment amount or currency does not match the selected subscription plan.',
          HTTP_STATUS.BAD_REQUEST,
          'PAYMENT_AMOUNT_MISMATCH'
        );
      }

      let finalStatus = gwPayment.status;
      if (finalStatus === 'authorized') {
        const captured = await paymentProviderService.captureGatewayPayment(
          params.providerPaymentId,
          payment.amountPaise,
          'INR'
        );
        finalStatus = captured.status;
      }

      if (finalStatus !== 'captured') {
        if (finalStatus === 'failed') {
          await this.handleFailedPayment({
            payment,
            reason: gwPayment.error_description || 'Razorpay reported payment failure',
            actorUserId: params.actorUserId,
          });
        }
        throw new AppError(
          `Payment is currently "${finalStatus}" and has not been captured by Razorpay.`,
          HTTP_STATUS.BAD_REQUEST,
          'PAYMENT_NOT_CAPTURED'
        );
      }
    }

    const settled = await this.applyVerifiedPaidActivation({
      payment,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
      actorUserId: params.actorUserId,
      activationSource: 'CHECKOUT_VERIFY',
    });

    return {
      deduplicated: settled.deduplicated,
      payment: serializeSubscriptionPayment(settled.payment),
      subscription: settled.subscription,
    };
  },

  async activatePaidSubscription(params: {
    payment: ISubscriptionPayment;
    providerPaymentId: string;
    providerSignature?: string;
    webhookEventId?: string;
    actorUserId?: string;
  }) {
    return this.applyVerifiedPaidActivation(params);
  },

  async renewSubscription(params: {
    restaurantId: string;
    planCode: ActivePaidPlanCode;
    provider: OnlinePaymentProvider;
    actorUserId: string;
    idempotencyKey?: string;
  }) {
    return this.createSubscriptionCheckoutOrder(params);
  },

  async processSubscriptionPayment(params: {
    restaurantId: string;
    provider: OnlinePaymentProvider;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
    actorUserId: string;
  }) {
    return this.verifySubscriptionPayment(params);
  },

  async handleFailedPayment(params: {
    payment: ISubscriptionPayment;
    reason: string;
    webhookEventId?: string;
    actorUserId?: string;
  }) {
    if (params.payment.status !== 'PAID') {
      params.payment.status = 'FAILED';
      params.payment.verificationStatus = 'FAILED';
      params.payment.failureReason = params.reason;
    }
    if (
      params.webhookEventId &&
      !params.payment.processedWebhookEventIds.includes(params.webhookEventId)
    ) {
      params.payment.processedWebhookEventIds.push(params.webhookEventId);
    }
    await params.payment.save();

    // Preserve existing Subscription.status and expiry dates; only track last failure state if not currently active
    await Subscription.findOneAndUpdate(
      { restaurantId: params.payment.restaurantId },
      {
        $set: {
          paymentStatus: 'FAILED',
          lastPaymentId: params.payment._id,
        },
      }
    );

    const refText =
      params.payment.internalPaymentReference ||
      params.payment.providerOrderId ||
      params.payment._id.toString();

    await notificationsService.create({
      restaurantId: params.payment.restaurantId.toString(),
      targetRoles: ['OWNER', 'MANAGER', 'SUPER_ADMIN'],
      type: 'SUBSCRIPTION_PAYMENT_FAILED',
      title: 'Subscription Payment Failed',
      message: `Your subscription payment could not be completed. Please try again. (Plan: ${params.payment.planName}, Amount: ₹${params.payment.amount}, Ref: ${refText}, Reason: ${params.reason})`,
      targetType: 'SubscriptionPayment',
      targetId: params.payment._id.toString(),
      deduplicationKey: `sub-fail:${params.payment._id.toString()}:${params.webhookEventId ?? 'client'}`,
    });

    await auditService.record({
      actorUserId: params.actorUserId ?? params.payment.createdBy?.toString(),
      restaurantId: params.payment.restaurantId,
      action: 'subscription.payment_failed',
      targetType: 'SubscriptionPayment',
      targetId: params.payment._id,
      metadata: {
        planCode: params.payment.planCode,
        amount: params.payment.amount,
        provider: params.payment.provider,
        reason: params.reason,
      },
    });

    return params.payment;
  },

  async handlePaymentWebhook(params: {
    provider: OnlinePaymentProvider;
    rawBody: string;
    signatureHeader?: string;
    timestampHeader?: string;
    eventId?: string;
    payload: Record<string, unknown>;
  }) {
    return this.handleSubscriptionWebhook(params);
  },

  async handleSubscriptionWebhook(params: {
    provider: OnlinePaymentProvider;
    rawBody: string;
    signatureHeader?: string;
    timestampHeader?: string;
    eventId?: string;
    payload: Record<string, unknown>;
  }) {
    if (params.provider === 'CASHFREE') {
      throw new AppError(
        'Cashfree webhooks are inactive.',
        HTTP_STATUS.BAD_REQUEST,
        'PAYMENT_PROVIDER_INACTIVE'
      );
    }

    const isValid = paymentProviderService.verifyWebhookSignature({
      provider: params.provider,
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      timestampHeader: params.timestampHeader,
    });

    if (!isValid) {
      throw new AppError(
        'Invalid subscription webhook signature',
        HTTP_STATUS.UNAUTHORIZED,
        'INVALID_WEBHOOK_SIGNATURE'
      );
    }

    const eventType = String(params.payload.event || params.payload.type || '');
    const providerOrderId = this.extractOrderIdFromWebhook(params.provider, params.payload);
    const providerPaymentId = this.extractPaymentIdFromWebhook(params.provider, params.payload);

    if (!providerOrderId) {
      return { handled: false, deduplicated: false, reason: 'NO_ORDER_ID' };
    }

    const payment = await SubscriptionPayment.findOne({
      provider: params.provider,
      providerOrderId,
    }).exec();

    if (!payment) {
      return { handled: false, deduplicated: false, reason: 'PAYMENT_NOT_FOUND' };
    }

    const webhookEventId =
      params.eventId ||
      `${params.provider}:${eventType}:${providerOrderId}:${providerPaymentId || 'none'}`;

    if (payment.processedWebhookEventIds.includes(webhookEventId)) {
      return {
        handled: true,
        deduplicated: true,
        payment: serializeSubscriptionPayment(payment),
      };
    }

    // Enforce global atomic deduplication on WebhookEvent collection
    try {
      await WebhookEvent.create({
        provider: params.provider,
        eventId: webhookEventId,
        eventType: eventType || 'unknown',
        providerOrderId,
        providerPaymentId,
        restaurantId: payment.restaurantId,
        processingResult: 'PROCESSED',
      });
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        return {
          handled: true,
          deduplicated: true,
          payment: serializeSubscriptionPayment(payment),
        };
      }
      throw err;
    }

    const normalizedEvent = eventType.toLowerCase();
    const isFailed =
      normalizedEvent === 'payment.failed' ||
      normalizedEvent.includes('fail') ||
      eventType.toUpperCase() === 'PAYMENT_FAILED_WEBHOOK';

    if (isFailed) {
      const entity = (
        params.payload.payload as {
          payment?: { entity?: { error_description?: string } };
        }
      )?.payment?.entity;
      await this.handleFailedPayment({
        payment,
        reason: entity?.error_description || `Gateway reported failure (${eventType})`,
        webhookEventId,
      });
      await WebhookEvent.updateOne(
        { provider: params.provider, eventId: webhookEventId },
        { $set: { processingResult: 'FAILED' } }
      );
      return {
        handled: true,
        deduplicated: false,
        payment: serializeSubscriptionPayment(payment),
      };
    }

    const isSuccessEvent =
      normalizedEvent === 'payment.captured' ||
      normalizedEvent === 'order.paid' ||
      normalizedEvent === '' ||
      normalizedEvent.includes('paid') ||
      normalizedEvent.includes('captured');

    if (!isSuccessEvent) {
      await WebhookEvent.updateOne(
        { provider: params.provider, eventId: webhookEventId },
        { $set: { processingResult: 'IGNORED' } }
      );
      return {
        handled: false,
        deduplicated: false,
        reason: `IGNORED_EVENT_${eventType}`,
      };
    }

    // Verify amount & currency inside webhook payload if provided
    const paymentEntity = (
      params.payload.payload as {
        payment?: { entity?: { amount?: number; currency?: string } };
        order?: { entity?: { amount?: number; currency?: string } };
      }
    )?.payment?.entity;
    const orderEntity = (
      params.payload.payload as {
        order?: { entity?: { amount?: number; currency?: string } };
      }
    )?.order?.entity;
    const entityAmount = paymentEntity?.amount ?? orderEntity?.amount;
    const entityCurrency = paymentEntity?.currency ?? orderEntity?.currency;

    if (entityCurrency && String(entityCurrency).toUpperCase() !== 'INR') {
      await this.handleFailedPayment({
        payment,
        reason: `Webhook currency mismatch (${entityCurrency})`,
        webhookEventId,
      });
      throw new AppError('Webhook payment currency mismatch', HTTP_STATUS.BAD_REQUEST, 'PAYMENT_AMOUNT_MISMATCH');
    }

    if (typeof entityAmount === 'number' && entityAmount !== payment.amountPaise) {
      await this.handleFailedPayment({
        payment,
        reason: `Webhook amount mismatch (expected ${payment.amountPaise} paise, got ${entityAmount})`,
        webhookEventId,
      });
      throw new AppError('Webhook payment amount mismatch', HTTP_STATUS.BAD_REQUEST, 'PAYMENT_AMOUNT_MISMATCH');
    }

    const settled = await this.applyVerifiedPaidActivation({
      payment,
      providerPaymentId: providerPaymentId || `wh_${Date.now()}`,
      webhookEventId,
      activationSource: 'WEBHOOK',
    });

    return {
      handled: true,
      deduplicated: settled.deduplicated,
      payment: serializeSubscriptionPayment(settled.payment),
    };
  },

  extractOrderIdFromWebhook(
    provider: OnlinePaymentProvider,
    payload: Record<string, unknown>
  ): string | undefined {
    if (provider === 'RAZORPAY') {
      const p = payload.payload as
        | {
            payment?: { entity?: { order_id?: string } };
            order?: { entity?: { id?: string } };
          }
        | undefined;
      return p?.payment?.entity?.order_id || p?.order?.entity?.id;
    }
    const order = (payload.data as { order?: { order_id?: string } } | undefined)?.order;
    return order?.order_id;
  },

  extractPaymentIdFromWebhook(
    provider: OnlinePaymentProvider,
    payload: Record<string, unknown>
  ): string | undefined {
    if (provider === 'RAZORPAY') {
      const p = payload.payload as { payment?: { entity?: { id?: string } } } | undefined;
      return p?.payment?.entity?.id;
    }
    const payment = (
      payload.data as { payment?: { cf_payment_id?: string | number } } | undefined
    )?.payment;
    return payment?.cf_payment_id ? String(payment.cf_payment_id) : undefined;
  },

  async reconcilePendingSubscriptionPayments(params?: {
    restaurantId?: string;
    limit?: number;
  }) {
    if (!paymentProviderService.isConfigured('RAZORPAY')) {
      return {
        checked: 0,
        reconciled: 0,
        failed: 0,
        skippedUnconfigured: true,
      };
    }

    const filter: Record<string, unknown> = {
      provider: 'RAZORPAY',
      status: 'PENDING',
      providerOrderId: { $exists: true, $ne: null },
    };
    if (params?.restaurantId) {
      filter.restaurantId = new mongoose.Types.ObjectId(params.restaurantId);
    }

    const pending = await SubscriptionPayment.find(filter)
      .sort({ createdAt: -1 })
      .limit(params?.limit ?? 25)
      .exec();

    let reconciled = 0;
    let failed = 0;

    for (const payment of pending) {
      if (!payment.providerOrderId) continue;

      payment.lastReconciledAt = new Date();
      payment.reconciliationAttempts = (payment.reconciliationAttempts ?? 0) + 1;

      try {
        const gwPayments = await paymentProviderService.fetchGatewayOrderPayments(
          payment.providerOrderId
        );

        let capturedPayment = gwPayments.find(
          (p) =>
            p.status === 'captured' &&
            p.currency === 'INR' &&
            Number(p.amount) === payment.amountPaise
        );

        if (!capturedPayment) {
          const authorizedPayment = gwPayments.find(
            (p) =>
              p.status === 'authorized' &&
              p.currency === 'INR' &&
              Number(p.amount) === payment.amountPaise
          );
          if (authorizedPayment) {
            const captured = await paymentProviderService.captureGatewayPayment(
              authorizedPayment.id,
              payment.amountPaise,
              'INR'
            );
            if (captured.status === 'captured') {
              capturedPayment = captured;
            }
          }
        }

        if (capturedPayment) {
          await this.applyVerifiedPaidActivation({
            payment,
            providerPaymentId: capturedPayment.id,
            activationSource: 'RECONCILIATION',
          });
          reconciled += 1;
          continue;
        }

        await payment.save();
      } catch {
        // Keep PENDING on transient gateway errors; never mark successful by timeout
        await payment.save();
        failed += 1;
      }
    }

    return {
      checked: pending.length,
      reconciled,
      failed,
      skippedUnconfigured: false,
    };
  },

  async assignManualSubscription(params: {
    restaurantId: string;
    planCode: SubscriptionPlanCode;
    status?: SaasSubscriptionStatus;
    startDate?: Date;
    endDate?: Date;
    notes?: string;
    actorUserId: string;
  }) {
    await this.ensureInrPlans();
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const restaurant = await Restaurant.findById(restObjId);
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const plan = await SubscriptionPlan.findOne({ code: params.planCode });
    const now = params.startDate ?? new Date();
    const isTrial = params.planCode === 'TRIAL';
    const settings = await this.getOrCreatePlatformSettings();

    const durationMonths =
      params.planCode === 'SIX_MONTHS' ? 6 : params.planCode === 'MONTHLY' ? 1 : 0;
    const defaultExpiry = isTrial
      ? addDays(now, settings.defaultTrialDays || 14)
      : addMonths(now, durationMonths || 1);
    const expiryDate = params.endDate ?? defaultExpiry;
    const status: SaasSubscriptionStatus =
      params.status ?? (isTrial ? 'TRIALING' : 'ACTIVE');

    const planName =
      plan?.name ??
      (isTrial
        ? `Free Trial (${settings.defaultTrialDays} Days)`
        : params.planCode === 'SIX_MONTHS'
          ? '6-Month Plan'
          : 'Monthly Plan');
    const amount = isTrial ? 0 : plan?.amount ?? (params.planCode === 'SIX_MONTHS' ? 1194 : 299);
    const amountPaise = isTrial ? 0 : plan?.amountPaise ?? amount * 100;

    const subscription = await Subscription.findOneAndUpdate(
      { restaurantId: restObjId },
      {
        $set: {
          planId: plan?._id,
          planCode: params.planCode,
          planName,
          amount,
          amountPaise,
          currency: 'INR',
          billingDurationMonths: durationMonths,
          billingCycle:
            params.planCode === 'SIX_MONTHS'
              ? 'SIX_MONTHS'
              : isTrial
                ? 'TRIAL'
                : 'MONTHLY',
          status,
          startDate: now,
          activatedAt: now,
          expiryDate,
          endDate: expiryDate,
          ...(isTrial ? { trialStartDate: now, trialEndDate: expiryDate } : {}),
          paymentStatus: 'SUCCESS',
          billingPeriodKey: `manual:${now.toISOString()}`,
          sentReminderKeys: [],
          nextReminderDate: computeNextReminderDate(expiryDate, now),
          cancelledAt: undefined,
          cancellationReason: undefined,
          assignedBy: new mongoose.Types.ObjectId(params.actorUserId),
          notes: params.notes,
          expiryNotifiedAt: undefined,
        },
      },
      { upsert: true, new: true }
    );
    menuCacheService.invalidateRestaurant(params.restaurantId);

    restaurant.subscription = {
      plan: params.planCode,
      status: mapToRestaurantSubscriptionStatus(status),
      startDate: now,
      expiryDate,
    };
    await restaurant.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'admin.subscription_assigned',
      targetType: 'Subscription',
      targetId: subscription._id,
      metadata: {
        planCode: params.planCode,
        planName,
        amount,
        currency: 'INR',
        status,
        expiryDate,
        reason: params.notes ?? 'Manual assignment by Super Admin',
      },
    });

    return subscription;
  },

  async extendTrial(params: {
    restaurantId: string;
    extraDays: number;
    reason: string;
    actorUserId: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const sub = await this.getOrInitRestaurantSubscription(params.restaurantId);
    const baseDate =
      sub.trialEndDate && sub.trialEndDate.getTime() > Date.now()
        ? sub.trialEndDate
        : sub.expiryDate && sub.expiryDate.getTime() > Date.now()
          ? sub.expiryDate
          : new Date();

    const newExpiry = addDays(baseDate, params.extraDays);
    sub.planCode = 'TRIAL';
    sub.planName = 'Free Trial (Extended)';
    sub.billingCycle = 'TRIAL';
    sub.status = 'TRIALING';
    sub.trialStartDate = sub.trialStartDate ?? sub.startDate ?? new Date();
    sub.trialEndDate = newExpiry;
    sub.expiryDate = newExpiry;
    sub.endDate = newExpiry;
    sub.billingPeriodKey = `trial-ext:${newExpiry.toISOString()}`;
    sub.sentReminderKeys = [];
    sub.nextReminderDate = computeNextReminderDate(newExpiry, new Date());
    sub.expiryNotifiedAt = undefined;
    sub.notes = `Trial extended by ${params.extraDays} day(s): ${params.reason}`;
    sub.assignedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await sub.save();
    menuCacheService.invalidateRestaurant(params.restaurantId);

    await Restaurant.findByIdAndUpdate(restObjId, {
      $set: {
        'subscription.plan': 'TRIAL',
        'subscription.status': 'TRIALING',
        'subscription.expiryDate': newExpiry,
      },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'admin.trial_extended',
      targetType: 'Subscription',
      targetId: sub._id,
      metadata: {
        extraDays: params.extraDays,
        newExpiry,
        reason: params.reason,
      },
    });

    return sub;
  },

  async extendPaidSubscription(params: {
    restaurantId: string;
    extraDays: number;
    reason: string;
    actorUserId: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const sub = await this.getOrInitRestaurantSubscription(params.restaurantId);
    const currentExpiry = sub.expiryDate ?? sub.endDate;
    const baseDate =
      currentExpiry && currentExpiry.getTime() > Date.now() ? currentExpiry : new Date();

    const newExpiry = addDays(baseDate, params.extraDays);
    if (sub.planCode === 'TRIAL') {
      sub.planCode = 'MONTHLY';
      sub.planName = 'Monthly Plan (Admin Extended)';
      sub.billingCycle = 'MONTHLY';
      sub.billingDurationMonths = 1;
    }
    sub.status = 'ACTIVE';
    sub.expiryDate = newExpiry;
    sub.endDate = newExpiry;
    sub.billingPeriodKey = `paid-ext:${newExpiry.toISOString()}`;
    sub.sentReminderKeys = [];
    sub.nextReminderDate = computeNextReminderDate(newExpiry, new Date());
    sub.expiryNotifiedAt = undefined;
    sub.notes = `Subscription extended by ${params.extraDays} day(s): ${params.reason}`;
    sub.assignedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await sub.save();
    menuCacheService.invalidateRestaurant(params.restaurantId);

    await Restaurant.findByIdAndUpdate(restObjId, {
      $set: {
        'subscription.plan': sub.planCode,
        'subscription.status': 'ACTIVE',
        'subscription.expiryDate': newExpiry,
      },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'admin.subscription_extended',
      targetType: 'Subscription',
      targetId: sub._id,
      metadata: {
        extraDays: params.extraDays,
        newExpiry,
        reason: params.reason,
      },
    });

    return sub;
  },

  async extendSubscription(params: {
    restaurantId: string;
    extraDays: number;
    reason: string;
    actorUserId: string;
  }) {
    return this.extendPaidSubscription(params);
  },

  async cancelSubscription(params: {
    restaurantId: string;
    reason: string;
    actorUserId: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const sub = await this.getOrInitRestaurantSubscription(params.restaurantId);
    const now = new Date();

    sub.status = 'CANCELLED';
    sub.autoRenew = false;
    sub.cancelledAt = now;
    sub.nextReminderDate = undefined;
    sub.cancellationReason = params.reason;
    sub.notes = `Cancelled: ${params.reason}`;
    await sub.save();
    menuCacheService.invalidateRestaurant(params.restaurantId);

    await Restaurant.findByIdAndUpdate(restObjId, {
      $set: {
        'subscription.status': 'CANCELLED',
      },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'admin.subscription_cancelled',
      targetType: 'Subscription',
      targetId: sub._id,
      metadata: {
        reason: params.reason,
        cancelledAt: now,
      },
    });

    return sub;
  },

  async listAdminSubscriptions(params: {
    status?: string;
    search?: string;
    expiringWithinDays?: number;
  }) {
    await this.ensureInrPlans();
    const rawSubs = await Subscription.find()
      .populate('restaurantId', 'name slug status email phone')
      .populate('planId', 'code name amount amountPaise billingDurationMonths currency')
      .sort({ updatedAt: -1 })
      .limit(200)
      .exec();

    const now = new Date();
    const synced: ISubscription[] = [];
    for (const s of rawSubs) {
      synced.push(await this.syncSubscriptionLifecycle(s, now));
    }

    const searchLower = params.search?.trim().toLowerCase() || '';
    const expiringCutoff = params.expiringWithinDays
      ? addDays(now, params.expiringWithinDays)
      : null;

    return synced
      .filter((s) => {
        if (params.status && params.status !== 'ALL' && s.status !== params.status) {
          return false;
        }
        if (expiringCutoff) {
          const exp = s.expiryDate ?? s.endDate ?? s.trialEndDate;
          if (!exp || exp.getTime() < now.getTime() || exp.getTime() > expiringCutoff.getTime()) {
            return false;
          }
        }
        if (searchLower) {
          const rest = s.restaurantId as unknown as { name?: string; slug?: string } | null;
          const nameMatch = rest?.name?.toLowerCase().includes(searchLower) ?? false;
          const slugMatch = rest?.slug?.toLowerCase().includes(searchLower) ?? false;
          if (!nameMatch && !slugMatch) return false;
        }
        return true;
      })
      .map((s) => {
        const exp = s.expiryDate ?? s.endDate ?? s.trialEndDate;
        return {
          id: s._id.toString(),
          restaurantId: s.restaurantId,
          planId: s.planId ?? null,
          planCode: s.planCode,
          planName: s.planName,
          amount: s.amount,
          amountPaise: s.amountPaise,
          currency: s.currency || 'INR',
          billingDurationMonths: s.billingDurationMonths,
          billingCycle: s.billingCycle,
          status: s.status,
          startDate: s.startDate,
          expiryDate: exp ?? null,
          endDate: exp ?? null,
          trialStartDate: s.trialStartDate ?? null,
          trialEndDate: s.trialEndDate ?? null,
          daysRemaining: getDaysRemaining(exp, now),
          paymentReference: s.paymentReference ?? null,
          lastPaymentAmount: s.lastPaymentAmount ?? null,
          lastPaymentDate: s.lastPaymentDate ?? null,
          renewalHistory: [...(s.renewalHistory ?? [])].slice(-10).reverse(),
          autoRenew: Boolean(s.autoRenew),
          notes: s.notes ?? null,
          updatedAt: s.updatedAt,
        };
      });
  },

  async listAdminSubscriptionPayments(params: {
    page: number;
    limit: number;
    status?: string;
    planCode?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (params.status && params.status !== 'ALL') {
      filter.status = params.status;
    }
    if (params.planCode && params.planCode !== 'ALL') {
      filter.planCode = params.planCode;
    }
    if (params.fromDate || params.toDate) {
      const createdAt: Record<string, Date> = {};
      if (params.fromDate) createdAt.$gte = new Date(params.fromDate);
      if (params.toDate) {
        const end = new Date(params.toDate);
        end.setHours(23, 59, 59, 999);
        createdAt.$lte = end;
      }
      filter.createdAt = createdAt;
    }

    if (params.search?.trim()) {
      const q = params.search.trim();
      const matchedRestaurants = await Restaurant.find({
        $or: [
          { name: { $regex: q, $options: 'i' } },
          { slug: { $regex: q, $options: 'i' } },
        ],
      })
        .select('_id')
        .lean();
      const restIds = matchedRestaurants.map((r) => r._id);
      filter.$or = [
        ...(restIds.length > 0 ? [{ restaurantId: { $in: restIds } }] : []),
        { providerOrderId: { $regex: q, $options: 'i' } },
        { providerPaymentId: { $regex: q, $options: 'i' } },
        { internalPaymentReference: { $regex: q, $options: 'i' } },
      ];
    }

    const skip = (params.page - 1) * params.limit;

    const [
      items,
      total,
      revenueByPlanAgg,
      statusCountsAgg,
      activePaidSubscriptionsCount,
      expiredSubscriptionsCount,
    ] = await Promise.all([
      SubscriptionPayment.find(filter)
        .populate('restaurantId', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      SubscriptionPayment.countDocuments(filter),
      SubscriptionPayment.aggregate<{ _id: string; totalInr: number; totalPaise: number; count: number }>([
        { $match: { status: 'PAID' } },
        {
          $group: {
            _id: '$planCode',
            totalInr: { $sum: '$amount' },
            totalPaise: { $sum: '$amountPaise' },
            count: { $sum: 1 },
          },
        },
      ]),
      SubscriptionPayment.aggregate<{ _id: string; count: number }>([
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
          },
        },
      ]),
      Subscription.countDocuments({
        status: { $in: ['ACTIVE', 'EXPIRING'] },
        planCode: { $in: ['MONTHLY', 'SIX_MONTHS'] },
      }),
      Subscription.countDocuments({ status: 'EXPIRED' }),
    ]);

    const monthlyRev = revenueByPlanAgg.find((r) => r._id === 'MONTHLY');
    const sixMonthRev = revenueByPlanAgg.find((r) => r._id === 'SIX_MONTHS');
    const totalCollectedInr = revenueByPlanAgg.reduce((acc, r) => acc + (r.totalInr ?? 0), 0);
    const totalCollectedPaise = revenueByPlanAgg.reduce((acc, r) => acc + (r.totalPaise ?? 0), 0);

    const paidCount = statusCountsAgg.find((s) => s._id === 'PAID')?.count ?? 0;
    const pendingCount = statusCountsAgg.find((s) => s._id === 'PENDING')?.count ?? 0;
    const failedCount = statusCountsAgg.find((s) => s._id === 'FAILED')?.count ?? 0;

    return {
      items: items.map((doc) => ({
        id: doc._id.toString(),
        restaurant: doc.restaurantId,
        internalPaymentReference: doc.internalPaymentReference ?? null,
        planCode: doc.planCode,
        planName: doc.planName,
        billingDurationMonths: doc.billingDurationMonths,
        amount: doc.amount,
        amountPaise: doc.amountPaise,
        currency: doc.currency || 'INR',
        provider: doc.provider,
        providerOrderId: doc.providerOrderId ?? null,
        providerPaymentId: doc.providerPaymentId ?? null,
        razorpayOrderId: doc.provider === 'RAZORPAY' ? (doc.providerOrderId ?? null) : null,
        razorpayPaymentId: doc.provider === 'RAZORPAY' ? (doc.providerPaymentId ?? null) : null,
        status: doc.status,
        verificationStatus: doc.verificationStatus ?? 'UNVERIFIED',
        failureReason: doc.failureReason ?? null,
        paidAt: doc.paidAt ?? null,
        createdAt: doc.createdAt,
      })),
      totalCollectedInr,
      totalCollectedPaise,
      analytics: {
        totalCollectedInr,
        totalCollectedPaise,
        monthlyRevenueInr: monthlyRev?.totalInr ?? 0,
        sixMonthRevenueInr: sixMonthRev?.totalInr ?? 0,
        paidCount,
        pendingCount,
        failedCount,
        activePaidSubscriptionsCount,
        expiredSubscriptionsCount,
      },
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },
};
