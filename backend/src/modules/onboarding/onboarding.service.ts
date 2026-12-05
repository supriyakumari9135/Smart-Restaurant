import crypto from 'crypto';
import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { getPermissionsForRole } from '../../constants/permissions';
import { USER_ROLES } from '../../constants/roles';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { IUser } from '../../models/user.model';
import { auditService } from '../../services/audit.service';
import { subscriptionService } from '../../services/subscription.service';
import { AppError } from '../../utils/AppError';
import { runInTransaction } from '../../utils/transaction';
import { RequestClientMeta, authService } from '../auth/auth.service';
import {
  CreateOnboardingRestaurantInput,
  UpdateRestaurantProfileInput,
} from './onboarding.validation';

function slugifyName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'restaurant';
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base = slugifyName(name);
  const existing = await Restaurant.findOne({ slug: base });
  if (!existing) {
    return base;
  }
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

async function generateTrackingId(): Promise<string> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 5; i += 1) {
    const code = crypto.randomBytes(3).toString('hex').toUpperCase();
    const candidate = `TRK-${year}-${code}`;
    const exists = await Restaurant.exists({ trackingId: candidate });
    if (!exists) return candidate;
  }
  return `TRK-${year}-${Date.now().toString(36).toUpperCase()}`;
}

export const onboardingService = {
  async getOnboardingStatus(user: IUser) {
    const ownedRestaurants = await Restaurant.find({ ownerId: user._id }).sort({ createdAt: -1 });
    const memberships = await RestaurantMembership.find({
      userId: user._id,
      status: 'ACTIVE',
    });

    const primaryRestaurant = ownedRestaurants[0] ?? null;

    return {
      emailVerified: user.emailVerified,
      hasRestaurant: ownedRestaurants.length > 0 || memberships.length > 0,
      onboardingStatus: primaryRestaurant?.onboardingStatus ?? 'INCOMPLETE',
      restaurant: primaryRestaurant,
    };
  },

  async createRestaurant(
    user: IUser,
    input: CreateOnboardingRestaurantInput,
    meta: RequestClientMeta
  ) {
    if (user.isSuperAdmin) {
      throw new AppError(
        'Super Admin accounts cannot onboard as restaurant owners',
        HTTP_STATUS.FORBIDDEN,
        'SUPER_ADMIN_ONBOARDING_FORBIDDEN'
      );
    }

    if (!user.emailVerified || user.accountStatus !== 'ACTIVE') {
      throw new AppError(
        'Verified active user account is required for onboarding',
        HTTP_STATUS.FORBIDDEN,
        'EMAIL_NOT_VERIFIED'
      );
    }

    // Prevent duplicate onboarding submission by the same owner
    const existingOwned = await Restaurant.findOne({ ownerId: user._id });
    if (existingOwned) {
      throw new AppError(
        'You have already completed restaurant onboarding',
        HTTP_STATUS.CONFLICT,
        'ONBOARDING_ALREADY_COMPLETED'
      );
    }

    const slug = await generateUniqueSlug(input.name);
    const trackingId = await generateTrackingId();
    const isReviewFlow = Boolean(input.submitForReview);
    const ownerPermissions = getPermissionsForRole(USER_ROLES.OWNER);

    const createdRestaurant = await runInTransaction(async (session) => {
      const [restaurant] = await Restaurant.create(
        [
          {
            name: input.name,
            slug,
            trackingId,
            email: input.email.toLowerCase(),
            phone: input.phone,
            restaurantType: input.restaurantType,
            description: input.description,
            tableCount: input.tableCount,
            logo: input.logo,
            address: input.address,
            ownerId: user._id,
            status: isReviewFlow ? 'INACTIVE' : 'ACTIVE',
            onboardingStatus: isReviewFlow ? 'INCOMPLETE' : 'COMPLETED',
            subscription: {
              plan: 'TRIAL',
              status: 'TRIALING',
              startDate: new Date(),
              expiryDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
            },
          },
        ],
        session ? { session } : undefined
      );

      await RestaurantMembership.create(
        [
          {
            userId: user._id,
            restaurantId: restaurant._id,
            role: USER_ROLES.OWNER,
            permissions: ownerPermissions,
            status: 'ACTIVE',
            joinedAt: new Date(),
          },
        ],
        session ? { session } : undefined
      );

      await subscriptionService.assignInitialSubscriptionOnRegistration(restaurant._id, session);

      return restaurant;
    });

    await auditService.record({
      actorUserId: user._id,
      restaurantId: createdRestaurant._id,
      action: 'restaurant.onboarded',
      targetType: 'Restaurant',
      targetId: createdRestaurant._id,
      metadata: {
        slug: createdRestaurant.slug,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    const sessionResult = await authService.issueSessionForExistingUser(
      user,
      createdRestaurant._id.toString(),
      meta
    );

    return {
      restaurant: createdRestaurant,
      session: sessionResult,
      trackingId: createdRestaurant.trackingId,
      underReview: isReviewFlow,
    };
  },

  async updateRestaurant(
    restaurantId: string,
    actorUserId: string,
    input: UpdateRestaurantProfileInput,
    meta: RequestClientMeta
  ) {
    const restaurant = await Restaurant.findById(new mongoose.Types.ObjectId(restaurantId));
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    if (input.name !== undefined) restaurant.name = input.name;
    if (input.email !== undefined) restaurant.email = input.email.toLowerCase();
    if (input.phone !== undefined) restaurant.phone = input.phone;
    if (input.restaurantType !== undefined) restaurant.restaurantType = input.restaurantType;
    if (input.description !== undefined) restaurant.description = input.description;
    if (input.tableCount !== undefined) restaurant.tableCount = input.tableCount;
    if (input.logo !== undefined) restaurant.logo = input.logo;
    if (input.address) {
      restaurant.address = {
        ...restaurant.address,
        ...input.address,
      };
    }

    await restaurant.save();

    await auditService.record({
      actorUserId,
      restaurantId: restaurant._id,
      action: 'restaurant.updated',
      targetType: 'Restaurant',
      targetId: restaurant._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });

    return restaurant;
  },
};
