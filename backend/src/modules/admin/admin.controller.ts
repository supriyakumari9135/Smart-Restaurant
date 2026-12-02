import { Request, Response } from 'express';
import { z } from 'zod';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AuditLog } from '../../models/auditLog.model';
import { RefreshSession } from '../../models/refreshSession.model';
import { RESTAURANT_STATUSES, Restaurant } from '../../models/restaurant.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { ACCOUNT_STATUSES, IUser, User } from '../../models/user.model';
import { auditService } from '../../services/audit.service';
import { emailService } from '../../services/email.service';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { assertValidObjectId } from '../../utils/sanitize';
import { serializeUser } from '../auth/auth.service';

export const adminListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.string().trim().optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateRestaurantStatusSchema = z.object({
  status: z.enum(RESTAURANT_STATUSES),
  reason: z.string().trim().max(300).optional(),
});

export const updateUserStatusSchema = z.object({
  accountStatus: z.enum(ACCOUNT_STATUSES),
  reason: z.string().trim().max(300).optional(),
});

export const getAdminDashboard = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const [
      totalRestaurants,
      activeRestaurants,
      suspendedRestaurants,
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalMemberships,
      recentAuditLogs,
    ] = await Promise.all([
      Restaurant.countDocuments(),
      Restaurant.countDocuments({ status: 'ACTIVE' }),
      Restaurant.countDocuments({ status: 'SUSPENDED' }),
      User.countDocuments({ isSuperAdmin: false }),
      User.countDocuments({ isSuperAdmin: false, accountStatus: 'ACTIVE' }),
      User.countDocuments({ isSuperAdmin: false, accountStatus: 'SUSPENDED' }),
      RestaurantMembership.countDocuments({ status: 'ACTIVE' }),
      AuditLog.find().sort({ timestamp: -1 }).limit(12),
    ]);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Super Admin dashboard metrics loaded.',
      data: {
        metrics: {
          totalRestaurants,
          activeRestaurants,
          suspendedRestaurants,
          totalUsers,
          activeUsers,
          suspendedUsers,
          totalMemberships,
        },
        recentAuditLogs,
      },
    });
  }
);

export const listAllRestaurants = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      page?: number;
      limit?: number;
      status?: string;
      search?: string;
    };

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (query.status) filter.status = query.status;
    if (query.search) {
      filter.$or = [
        { name: { $regex: query.search, $options: 'i' } },
        { slug: { $regex: query.search, $options: 'i' } },
        { email: { $regex: query.search, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      Restaurant.find(filter)
        .populate<{ ownerId: IUser | null }>('ownerId', 'name email accountStatus')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Restaurant.countDocuments(filter),
    ]);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform restaurants fetched successfully.',
      data: items.map((r) => ({
        id: r._id.toString(),
        name: r.name,
        slug: r.slug,
        email: r.email,
        phone: r.phone,
        restaurantType: r.restaurantType,
        status: r.status,
        onboardingStatus: r.onboardingStatus,
        subscription: r.subscription,
        owner: r.ownerId
          ? {
              id: r.ownerId._id.toString(),
              name: r.ownerId.name,
              email: r.ownerId.email,
            }
          : null,
        createdAt: r.createdAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }
);

export const listAllUsers = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
  };

  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const skip = (page - 1) * limit;

  const filter: Record<string, unknown> = {};
  if (query.status) filter.accountStatus = query.status;
  if (query.search) {
    filter.$or = [
      { name: { $regex: query.search, $options: 'i' } },
      { email: { $regex: query.search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Platform users fetched successfully.',
    data: users.map(serializeUser),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

export const updateRestaurantStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantObjectId = assertValidObjectId(String(req.params.id), 'restaurant ID');
    const restaurant = await Restaurant.findById(restaurantObjectId);

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const previousStatus = restaurant.status;
    restaurant.status = req.body.status;
    await restaurant.save();

    if (req.body.status !== 'ACTIVE') {
      await RefreshSession.updateMany(
        { activeRestaurantId: restaurant._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), revokedReason: 'RESTAURANT_SUSPENDED_BY_ADMIN' } }
      );
    }

    const owner = await User.findById(restaurant.ownerId);
    if (owner) {
      await emailService.sendAccountStatusNotification({
        to: owner.email,
        name: owner.name,
        subject: `Restaurant status updated: ${restaurant.name}`,
        statusMessage: `Your restaurant "${restaurant.name}" status was changed from ${previousStatus} to ${restaurant.status}.${
          req.body.reason ? ` Note: ${req.body.reason}` : ''
        }`,
      });
    }

    await auditService.record({
      actorUserId: req.auth!.userId,
      restaurantId: restaurant._id,
      action:
        restaurant.status === 'SUSPENDED'
          ? 'admin.restaurant_suspended'
          : 'admin.restaurant_status_updated',
      targetType: 'Restaurant',
      targetId: restaurant._id,
      metadata: {
        previousStatus,
        newStatus: restaurant.status,
        reason: req.body.reason,
        ipAddress: req.ip,
      },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Restaurant status updated to ${restaurant.status}.`,
      data: {
        id: restaurant._id.toString(),
        status: restaurant.status,
      },
    });
  }
);

export const updateUserStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userObjectId = assertValidObjectId(String(req.params.id), 'user ID');
    const user = await User.findById(userObjectId);

    if (!user) {
      throw new AppError('User not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
    }

    if (user._id.toString() === req.auth!.userId) {
      throw new AppError(
        'Super Admin cannot suspend or disable their own account',
        HTTP_STATUS.FORBIDDEN,
        'SELF_STATUS_MODIFICATION_FORBIDDEN'
      );
    }

    const previousStatus = user.accountStatus;
    user.accountStatus = req.body.accountStatus;
    await user.save();

    if (user.accountStatus !== 'ACTIVE') {
      await RefreshSession.updateMany(
        { userId: user._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), revokedReason: 'USER_STATUS_CHANGED_BY_ADMIN' } }
      );
    }

    await auditService.record({
      actorUserId: req.auth!.userId,
      action: 'admin.user_status_updated',
      targetType: 'User',
      targetId: user._id,
      metadata: {
        previousStatus,
        newStatus: user.accountStatus,
        reason: req.body.reason,
        ipAddress: req.ip,
      },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `User account status updated to ${user.accountStatus}.`,
      data: serializeUser(user),
    });
  }
);
