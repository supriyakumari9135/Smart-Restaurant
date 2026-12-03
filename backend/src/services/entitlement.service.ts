import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus';
import { MenuItem } from '../models/menuItem.model';
import { PlatformSettings } from '../models/platformSettings.model';
import { RestaurantMembership } from '../models/restaurantMembership.model';
import { ISubscription, Subscription } from '../models/subscription.model';
import { ISubscriptionPlan, SubscriptionPlan } from '../models/subscriptionPlan.model';
import { Table } from '../models/table.model';
import { AppError } from '../utils/AppError';

const DEFAULT_PLANS = [
  {
    name: 'Free Trial',
    code: 'TRIAL' as const,
    description: '14-day full evaluation plan for new restaurant workspaces.',
    monthlyPrice: 0,
    yearlyPrice: 0,
    currency: 'USD',
    limits: {
      maxStaffAccounts: 15,
      maxTables: 30,
      maxMenuItems: 200,
      maxBranches: 1,
      analyticsEnabled: true,
      onlinePaymentsEnabled: true,
    },
    isActive: true,
  },
  {
    name: 'Starter',
    code: 'STARTER' as const,
    description: 'Essential QR ordering, menu, and kitchen workflow for small venues.',
    monthlyPrice: 49,
    yearlyPrice: 490,
    currency: 'USD',
    limits: {
      maxStaffAccounts: 10,
      maxTables: 20,
      maxMenuItems: 100,
      maxBranches: 1,
      analyticsEnabled: true,
      onlinePaymentsEnabled: true,
    },
    isActive: true,
  },
  {
    name: 'Growth',
    code: 'GROWTH' as const,
    description: 'Expanded capacity with full analytics, KDS, and service management.',
    monthlyPrice: 129,
    yearlyPrice: 1290,
    currency: 'USD',
    limits: {
      maxStaffAccounts: 40,
      maxTables: 80,
      maxMenuItems: 500,
      maxBranches: 3,
      analyticsEnabled: true,
      onlinePaymentsEnabled: true,
    },
    isActive: true,
  },
  {
    name: 'Enterprise',
    code: 'ENTERPRISE' as const,
    description: 'High-volume hospitality operations and custom multi-unit scale.',
    monthlyPrice: 299,
    yearlyPrice: 2990,
    currency: 'USD',
    limits: {
      maxStaffAccounts: 250,
      maxTables: 500,
      maxMenuItems: 2500,
      maxBranches: 25,
      analyticsEnabled: true,
      onlinePaymentsEnabled: true,
    },
    isActive: true,
  },
];

export const entitlementService = {
  async ensureDefaultPlans(): Promise<ISubscriptionPlan[]> {
    const existingCount = await SubscriptionPlan.countDocuments({});
    if (existingCount === 0) {
      for (const plan of DEFAULT_PLANS) {
        await SubscriptionPlan.findOneAndUpdate(
          { code: plan.code },
          { $setOnInsert: plan },
          { upsert: true, new: true }
        );
      }
    }
    return SubscriptionPlan.find().sort({ monthlyPrice: 1 }).exec();
  },

  async getOrCreatePlatformSettings() {
    const settings = await PlatformSettings.findOneAndUpdate(
      { key: 'GLOBAL' },
      {
        $setOnInsert: {
          key: 'GLOBAL',
          defaultTrialDays: 14,
          gracePeriodDays: 7,
          maintenanceMode: false,
          supportEmail: 'support@smartrestaurantos.local',
          allowSelfServiceRegistration: true,
        },
      },
      { upsert: true, new: true }
    );
    return settings;
  },

  async getRestaurantEntitlements(restaurantId: string) {
    await this.ensureDefaultPlans();
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    let subscription: ISubscription | null = await Subscription.findOne({
      restaurantId: restObjectId,
    }).exec();

    if (!subscription) {
      const trialPlan = await SubscriptionPlan.findOne({ code: 'TRIAL' }).exec();
      const platformSettings = await this.getOrCreatePlatformSettings();
      if (trialPlan) {
        const endDate = new Date(
          Date.now() + platformSettings.defaultTrialDays * 24 * 60 * 60 * 1000
        );
        const graceEndsAt = new Date(
          endDate.getTime() + platformSettings.gracePeriodDays * 24 * 60 * 60 * 1000
        );
        try {
          subscription = await Subscription.findOneAndUpdate(
            { restaurantId: restObjectId },
            {
              $setOnInsert: {
                restaurantId: restObjectId,
                planId: trialPlan._id,
                planCode: trialPlan.code,
                billingCycle: 'MONTHLY',
                status: 'TRIALING',
                startDate: new Date(),
                endDate,
                gracePeriodEndsAt: graceEndsAt,
              },
            },
            { upsert: true, new: true }
          );
        } catch {
          subscription = await Subscription.findOne({ restaurantId: restObjectId }).exec();
        }
      }
    }

    const plan = subscription
      ? await SubscriptionPlan.findById(subscription.planId).lean()
      : await SubscriptionPlan.findOne({ code: 'TRIAL' }).lean();

    const now = new Date();
    const inGracePeriod =
      subscription?.status === 'GRACE_PERIOD' ||
      (subscription?.endDate !== undefined &&
        subscription.endDate < now &&
        subscription.gracePeriodEndsAt !== undefined &&
        subscription.gracePeriodEndsAt >= now);

    const isExpiredLocked =
      subscription?.status === 'EXPIRED' ||
      subscription?.status === 'CANCELLED' ||
      (subscription?.gracePeriodEndsAt !== undefined &&
        subscription.gracePeriodEndsAt < now &&
        subscription.status !== 'ACTIVE');

    return {
      subscription: subscription
        ? {
            id: subscription._id.toString(),
            planCode: subscription.planCode,
            billingCycle: subscription.billingCycle,
            status: inGracePeriod
              ? ('GRACE_PERIOD' as const)
              : isExpiredLocked
                ? ('EXPIRED' as const)
                : subscription.status,
            startDate: subscription.startDate,
            endDate: subscription.endDate,
            gracePeriodEndsAt: subscription.gracePeriodEndsAt,
          }
        : null,
      limits: plan?.limits ?? DEFAULT_PLANS[0].limits,
      // Historical data access is NEVER blocked when expired; only new resource creation / paid addons are restricted
      canCreateNewResources: !isExpiredLocked,
      inGracePeriod,
    };
  },

  async assertResourceQuota(
    restaurantId: string,
    resource: 'STAFF' | 'TABLES' | 'MENU_ITEMS'
  ): Promise<void> {
    const entitlement = await this.getRestaurantEntitlements(restaurantId);
    if (!entitlement.canCreateNewResources) {
      throw new AppError(
        'Subscription expired beyond grace period. Historical records remain readable; renew plan to add new items.',
        HTTP_STATUS.FORBIDDEN,
        'SUBSCRIPTION_EXPIRED'
      );
    }

    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    if (resource === 'STAFF') {
      const count = await RestaurantMembership.countDocuments({
        restaurantId: restObjectId,
        status: { $in: ['ACTIVE', 'INVITED'] },
      });
      if (count >= entitlement.limits.maxStaffAccounts) {
        throw new AppError(
          `Staff limit (${entitlement.limits.maxStaffAccounts}) reached for your current subscription plan.`,
          HTTP_STATUS.FORBIDDEN,
          'PLAN_LIMIT_STAFF_REACHED'
        );
      }
    } else if (resource === 'TABLES') {
      const count = await Table.countDocuments({ restaurantId: restObjectId, isActive: true });
      if (count >= entitlement.limits.maxTables) {
        throw new AppError(
          `Table limit (${entitlement.limits.maxTables}) reached for your current subscription plan.`,
          HTTP_STATUS.FORBIDDEN,
          'PLAN_LIMIT_TABLES_REACHED'
        );
      }
    } else if (resource === 'MENU_ITEMS') {
      const count = await MenuItem.countDocuments({
        restaurantId: restObjectId,
        isArchived: { $ne: true },
      });
      if (count >= entitlement.limits.maxMenuItems) {
        throw new AppError(
          `Menu item limit (${entitlement.limits.maxMenuItems}) reached for your current subscription plan.`,
          HTTP_STATUS.FORBIDDEN,
          'PLAN_LIMIT_MENU_ITEMS_REACHED'
        );
      }
    }
  },
};
