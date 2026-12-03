import { HTTP_STATUS } from '../constants/httpStatus';
import { ISubscriptionPlan } from '../models/subscriptionPlan.model';
import { AppError } from '../utils/AppError';
import { DEFAULT_INR_PLANS, subscriptionService } from './subscription.service';

export const entitlementService = {
  async ensureDefaultPlans(): Promise<ISubscriptionPlan[]> {
    return subscriptionService.ensureInrPlans();
  },

  async getOrCreatePlatformSettings() {
    return subscriptionService.getOrCreatePlatformSettings();
  },

  async getRestaurantEntitlements(restaurantId: string) {
    const subscription = await subscriptionService.getOrInitRestaurantSubscription(restaurantId);
    const isExpiredLocked =
      subscription.status === 'EXPIRED' || subscription.status === 'CANCELLED';

    return {
      subscription: {
        id: subscription._id.toString(),
        planCode: subscription.planCode,
        planName: subscription.planName,
        amount: subscription.amount,
        amountPaise: subscription.amountPaise,
        currency: subscription.currency || 'INR',
        billingDurationMonths: subscription.billingDurationMonths,
        billingCycle: subscription.billingCycle,
        status: subscription.status,
        startDate: subscription.startDate,
        expiryDate: subscription.expiryDate ?? subscription.endDate,
        endDate: subscription.endDate ?? subscription.expiryDate,
        trialStartDate: subscription.trialStartDate,
        trialEndDate: subscription.trialEndDate,
      },
      limits: DEFAULT_INR_PLANS[0].limits,
      // Historical data access is NEVER blocked when expired; only new resource creation is restricted
      canCreateNewResources: !isExpiredLocked,
      inGracePeriod: subscription.status === 'EXPIRING',
    };
  },

  async assertResourceQuota(
    restaurantId: string,
    _resource: 'STAFF' | 'TABLES' | 'MENU_ITEMS'
  ): Promise<void> {
    const entitlement = await this.getRestaurantEntitlements(restaurantId);
    if (!entitlement.canCreateNewResources) {
      throw new AppError(
        'Subscription or free trial has ended. Historical records remain readable; subscribe or renew to add new items.',
        HTTP_STATUS.FORBIDDEN,
        'SUBSCRIPTION_EXPIRED'
      );
    }
    // No artificial table, staff, or menu item quota restrictions on active/trialing plans.
  },
};
