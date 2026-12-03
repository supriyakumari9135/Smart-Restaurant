import mongoose, { ClientSession } from 'mongoose';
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
import { notificationsService } from '../modules/notifications/notifications.service';
import { AppError } from '../utils/AppError';
import { runInTransaction } from '../utils/transaction';
import { auditService } from './audit.service';
import { OnlinePaymentProvider, paymentProviderService } from './paymentProvider.service';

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
    planCode: doc.planCode,
    planName: doc.planName,
    billingDurationMonths: doc.billingDurationMonths,
    amount: doc.amount,
    amountPaise: doc.amountPaise,
    currency: doc.currency || 'INR',
    provider: doc.provider,
    providerOrderId: doc.providerOrderId ?? null,
    providerPaymentId: doc.providerPaymentId ?? null,
    status: doc.status,
    failureReason: doc.failureReason ?? null,
    paidAt: doc.paidAt ?? null,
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

  async assignInitialSubscriptionOnRegistration(
    restaurantId: mongoose.Types.ObjectId | string,
    session?: ClientSession
  ) {
    const restObjectId =
      typeof restaurantId === 'string' ? new mongoose.Types.ObjectId(restaurantId) : restaurantId;
    const settings = await this.getOrCreatePlatformSettings();
    const now = new Date();

    if (settings.freeTrialEnabled ?? true) {
      const trialDays = Math.max(1, settings.defaultTrialDays || 14);
      const trialEndDate = addDays(now, trialDays);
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
            expiryDate: trialEndDate,
            endDate: trialEndDate,
            trialStartDate: now,
            trialEndDate,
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

      return sub;
    }

    // Free trials disabled -> do NOT create an active trial; direct owner to pick a paid plan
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
          autoRenew: false,
          notes: 'Free trials disabled; owner must subscribe to Monthly or 6-Month plan.',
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

    return sub;
  },

  async syncSubscriptionLifecycle(
    subscription: ISubscription,
    now = new Date()
  ): Promise<ISubscription> {
    const settings = await this.getOrCreatePlatformSettings();
    const expiringSoonDays = settings.expiringSoonDays ?? 5;
    const expiryDate =
      subscription.status === 'TRIALING'
        ? subscription.trialEndDate ?? subscription.expiryDate ?? subscription.endDate
        : subscription.expiryDate ?? subscription.endDate;

    let nextStatus = subscription.status;
    let shouldNotifyExpiry = false;

    if (subscription.status === 'TRIALING' && expiryDate) {
      if (expiryDate.getTime() < now.getTime()) {
        nextStatus = 'EXPIRED';
        if (!subscription.expiryNotifiedAt) {
          shouldNotifyExpiry = true;
          subscription.expiryNotifiedAt = now;
        }
      }
    } else if (
      (subscription.status === 'ACTIVE' || subscription.status === 'EXPIRING') &&
      expiryDate
    ) {
      if (expiryDate.getTime() < now.getTime()) {
        nextStatus = 'EXPIRED';
        if (!subscription.expiryNotifiedAt) {
          shouldNotifyExpiry = true;
          subscription.expiryNotifiedAt = now;
        }
      } else if (expiryDate.getTime() <= addDays(now, expiringSoonDays).getTime()) {
        nextStatus = 'EXPIRING';
      } else {
        nextStatus = 'ACTIVE';
      }
    }

    if (nextStatus !== subscription.status || shouldNotifyExpiry) {
      subscription.status = nextStatus;
      await subscription.save();

      await Restaurant.findByIdAndUpdate(subscription.restaurantId, {
        $set: {
          'subscription.status': mapToRestaurantSubscriptionStatus(nextStatus),
          'subscription.expiryDate': expiryDate,
        },
      });
    }

    if (shouldNotifyExpiry) {
      await notificationsService.create({
        restaurantId: subscription.restaurantId.toString(),
        targetRoles: ['OWNER'],
        type: 'SUBSCRIPTION_EXPIRED',
        title:
          subscription.planCode === 'TRIAL'
            ? 'Your Free Trial Has Ended'
            : 'Your Restaurant Subscription Has Expired',
        message:
          subscription.planCode === 'TRIAL'
            ? 'Your free trial has ended. Subscribe to Monthly Plan (₹299) or 6-Month Plan (₹1,194) to continue.'
            : 'Your paid subscription has expired. Renew your plan to restore full platform operations.',
        targetType: 'Subscription',
        targetId: subscription._id.toString(),
      });
    }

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
      bannerMessage = 'Your subscription has expired. Subscribe or renew to continue using all features.';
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
    provider: OnlinePaymentProvider;
    actorUserId: string;
    idempotencyKey?: string;
  }) {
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
          amountMinor: existingIdempotent.amountPaise,
          currency: 'INR',
        },
      };
    }

    const receipt = `sub_${params.restaurantId.slice(-8)}_${Date.now()}`;
    const gatewayOrder = await paymentProviderService.createGatewayOrder({
      provider: params.provider,
      amountMinor: amountPaise,
      currency: 'INR',
      receipt,
      customerName: restaurant.name,
      customerPhone: restaurant.phone,
      customerEmail: restaurant.email,
      notes: {
        type: 'SAAS_SUBSCRIPTION',
        restaurantId: params.restaurantId,
        planCode: plan.code,
      },
    });

    const payment = await SubscriptionPayment.create({
      restaurantId: restObjectId,
      subscriptionId: subscription._id,
      planCode: plan.code,
      planName: plan.name,
      billingDurationMonths: plan.billingDurationMonths,
      amount: amountInr,
      amountPaise,
      currency: 'INR',
      provider: params.provider,
      providerOrderId: gatewayOrder.providerOrderId,
      status: 'PENDING',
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
  }) {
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
      payment.providerPaymentId = params.providerPaymentId;
      if (params.providerSignature) payment.providerSignature = params.providerSignature;
      payment.paidAt = new Date();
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
      const newExpiry = addMonths(baseForExpiry, plan.billingDurationMonths);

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
            expiryDate: newExpiry,
            endDate: newExpiry,
            paymentReference: params.providerPaymentId,
            expiryNotifiedAt: undefined,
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
        },
      });
    }

    return result;
  },

  async verifySubscriptionPayment(params: {
    restaurantId: string;
    provider: OnlinePaymentProvider;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
    actorUserId: string;
  }) {
    const payment = await SubscriptionPayment.findOne({
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
      providerOrderId: params.providerOrderId,
      provider: params.provider,
    }).exec();

    if (!payment) {
      throw new AppError(
        'Subscription payment order not found for this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'PAYMENT_NOT_FOUND'
      );
    }

    const isValid = paymentProviderService.verifyClientSignature({
      provider: params.provider,
      providerOrderId: params.providerOrderId,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
    });

    if (!isValid) {
      payment.status = 'FAILED';
      payment.failureReason = 'Signature verification failed';
      await payment.save();
      throw new AppError(
        'Invalid payment signature. Subscription was not activated.',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    const settled = await this.applyVerifiedPaidActivation({
      payment,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
      actorUserId: params.actorUserId,
    });

    return {
      deduplicated: settled.deduplicated,
      payment: serializeSubscriptionPayment(settled.payment),
      subscription: settled.subscription,
    };
  },

  async handleSubscriptionWebhook(params: {
    provider: OnlinePaymentProvider;
    rawBody: string;
    signatureHeader?: string;
    timestampHeader?: string;
    eventId?: string;
    payload: Record<string, unknown>;
  }) {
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
      return { handled: false, reason: 'NO_ORDER_ID' };
    }

    const payment = await SubscriptionPayment.findOne({
      provider: params.provider,
      providerOrderId,
    }).exec();

    if (!payment) {
      return { handled: false, reason: 'PAYMENT_NOT_FOUND' };
    }

    const webhookEventId =
      params.eventId || `${params.provider}:${eventType}:${providerOrderId}:${providerPaymentId || 'none'}`;

    if (payment.processedWebhookEventIds.includes(webhookEventId)) {
      return {
        handled: true,
        deduplicated: true,
        payment: serializeSubscriptionPayment(payment),
      };
    }

    const isFailed =
      eventType.toLowerCase().includes('fail') || eventType.toUpperCase() === 'PAYMENT_FAILED_WEBHOOK';

    if (isFailed) {
      if (payment.status !== 'PAID') {
        payment.status = 'FAILED';
        payment.failureReason = `Gateway reported failure (${eventType})`;
      }
      payment.processedWebhookEventIds.push(webhookEventId);
      await payment.save();
      return {
        handled: true,
        deduplicated: false,
        payment: serializeSubscriptionPayment(payment),
      };
    }

    const settled = await this.applyVerifiedPaidActivation({
      payment,
      providerPaymentId: providerPaymentId || `wh_${Date.now()}`,
      webhookEventId,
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
      const entity = (
        payload.payload as { payment?: { entity?: { order_id?: string } } } | undefined
      )?.payment?.entity;
      return entity?.order_id;
    }
    const order = (payload.data as { order?: { order_id?: string } } | undefined)?.order;
    return order?.order_id;
  },

  extractPaymentIdFromWebhook(
    provider: OnlinePaymentProvider,
    payload: Record<string, unknown>
  ): string | undefined {
    if (provider === 'RAZORPAY') {
      const entity = (
        payload.payload as { payment?: { entity?: { id?: string } } } | undefined
      )?.payment?.entity;
      return entity?.id;
    }
    const payment = (
      payload.data as { payment?: { cf_payment_id?: string | number } } | undefined
    )?.payment;
    return payment?.cf_payment_id ? String(payment.cf_payment_id) : undefined;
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
          expiryDate,
          endDate: expiryDate,
          ...(isTrial ? { trialStartDate: now, trialEndDate: expiryDate } : {}),
          assignedBy: new mongoose.Types.ObjectId(params.actorUserId),
          notes: params.notes,
          expiryNotifiedAt: undefined,
        },
      },
      { upsert: true, new: true }
    );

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
    sub.expiryNotifiedAt = undefined;
    sub.notes = `Trial extended by ${params.extraDays} day(s): ${params.reason}`;
    sub.assignedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await sub.save();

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
    sub.expiryNotifiedAt = undefined;
    sub.notes = `Subscription extended by ${params.extraDays} day(s): ${params.reason}`;
    sub.assignedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await sub.save();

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
    sub.cancellationReason = params.reason;
    sub.notes = `Cancelled: ${params.reason}`;
    await sub.save();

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
  }) {
    const filter: Record<string, unknown> = {};
    if (params.status && params.status !== 'ALL') {
      filter.status = params.status;
    }
    const skip = (params.page - 1) * params.limit;

    const [items, total, revenueAgg] = await Promise.all([
      SubscriptionPayment.find(filter)
        .populate('restaurantId', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      SubscriptionPayment.countDocuments(filter),
      SubscriptionPayment.aggregate<{ _id: null; totalInr: number; totalPaise: number }>([
        { $match: { status: 'PAID' } },
        {
          $group: {
            _id: null,
            totalInr: { $sum: '$amount' },
            totalPaise: { $sum: '$amountPaise' },
          },
        },
      ]),
    ]);

    return {
      items: items.map((doc) => ({
        id: doc._id.toString(),
        restaurant: doc.restaurantId,
        planCode: doc.planCode,
        planName: doc.planName,
        billingDurationMonths: doc.billingDurationMonths,
        amount: doc.amount,
        amountPaise: doc.amountPaise,
        currency: doc.currency || 'INR',
        provider: doc.provider,
        providerOrderId: doc.providerOrderId ?? null,
        providerPaymentId: doc.providerPaymentId ?? null,
        status: doc.status,
        failureReason: doc.failureReason ?? null,
        paidAt: doc.paidAt ?? null,
        createdAt: doc.createdAt,
      })),
      totalCollectedInr: revenueAgg[0]?.totalInr ?? 0,
      totalCollectedPaise: revenueAgg[0]?.totalPaise ?? 0,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },
};
