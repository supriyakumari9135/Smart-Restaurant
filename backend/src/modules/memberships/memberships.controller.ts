import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { RefreshSession } from '../../models/refreshSession.model';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { REFRESH_COOKIE_NAME } from '../../middleware/csrf.middleware';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { hashToken } from '../../utils/crypto';
import { assertValidObjectId } from '../../utils/sanitize';
import { formatSessionPayload, setAuthCookies } from '../auth/auth.controller';
import { authService, loadActiveUserMemberships } from '../auth/auth.service';

export const switchMembershipSchema = z.object({
  restaurantId: z.string().trim().min(1, 'restaurantId is required'),
});

export const listMemberships = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const memberships = await loadActiveUserMemberships(req.auth!.user._id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Memberships fetched successfully.',
    data: { memberships },
  });
});

export const getActiveMembership = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Active restaurant membership loaded.',
      data: {
        restaurant: req.tenant!.restaurant,
        membership: {
          id: req.tenant!.membership._id.toString(),
          restaurantId: req.tenant!.restaurantId,
          restaurantName: req.tenant!.restaurant.name,
          restaurantSlug: req.tenant!.restaurant.slug,
          restaurantStatus: req.tenant!.restaurant.status,
          onboardingStatus: req.tenant!.restaurant.onboardingStatus,
          role: req.tenant!.role,
          permissions: req.tenant!.permissions,
          status: req.tenant!.membership.status,
        },
      },
    });
  }
);

export const switchMembership = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (req.auth!.isSuperAdmin) {
      throw new AppError(
        'Super Admin does not hold restaurant memberships',
        HTTP_STATUS.FORBIDDEN,
        'FORBIDDEN'
      );
    }

    const restaurantObjectId = assertValidObjectId(req.body.restaurantId, 'restaurant ID');

    const membership = await RestaurantMembership.findOne({
      userId: req.auth!.user._id,
      restaurantId: restaurantObjectId,
      status: 'ACTIVE',
    });

    if (!membership) {
      throw new AppError(
        'You do not have an active membership in the requested restaurant',
        HTTP_STATUS.FORBIDDEN,
        'MEMBERSHIP_INACTIVE_OR_MISSING'
      );
    }

    const restaurant = await Restaurant.findById(restaurantObjectId);
    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'Target restaurant is not active',
        HTTP_STATUS.FORBIDDEN,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    // Revoke previous refresh token if present and issue a freshly scoped session
    const rawRefreshToken = req.signedCookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawRefreshToken) {
      await RefreshSession.updateOne(
        { tokenHash: hashToken(rawRefreshToken), revokedAt: { $exists: false } },
        {
          $set: {
            revokedAt: new Date(),
            revokedReason: 'WORKSPACE_SWITCH',
            activeRestaurantId: new mongoose.Types.ObjectId(restaurant._id),
          },
        }
      );
    }

    const session = await authService.issueSessionForExistingUser(
      req.auth!.user,
      restaurant._id.toString(),
      { ipAddress: req.ip, userAgent: req.get('user-agent') }
    );

    setAuthCookies(res, session.rawRefreshToken, session.refreshExpiresAt);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Switched active workspace to ${restaurant.name}.`,
      data: formatSessionPayload(session),
    });
  }
);
