import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AuditLog } from '../../models/auditLog.model';
import { RefreshSession } from '../../models/refreshSession.model';
import { RESTAURANT_STATUSES, Restaurant } from '../../models/restaurant.model';
import {
  BILLING_CYCLES,
  SAAS_SUBSCRIPTION_STATUSES,
} from '../../models/subscription.model';
import {
  ACTIVE_PAID_PLAN_CODES,
  SUBSCRIPTION_PLAN_CODES,
  SubscriptionPlan,
} from '../../models/subscriptionPlan.model';
import { ACCOUNT_STATUSES, IUser, User } from '../../models/user.model';
import { accountDeletionService } from '../../services/accountDeletion.service';
import { auditService } from '../../services/audit.service';
import { emailService } from '../../services/email.service';
import { entitlementService } from '../../services/entitlement.service';
import {
  serializeSubscriptionPlan,
  subscriptionService,
} from '../../services/subscription.service';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { assertValidObjectId } from '../../utils/sanitize';
import { serializeUser } from '../auth/auth.service';
import { adminService } from './admin.service';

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

export const reviewOwnerRegistrationSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: z.string().trim().max(500).optional(),
});

export const getAdminDashboard = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const rawRange = String(req.query.range ?? '30d');
    const range = (['today', '7d', '30d', '6m', 'all'] as const).includes(
      rawRange as 'today' | '7d' | '30d' | '6m' | 'all'
    )
      ? (rawRange as 'today' | '7d' | '30d' | '6m' | 'all')
      : '30d';

    const data = await adminService.getDashboardOverview(range);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Super Admin dashboard metrics loaded.',
      data,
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
      { registrationTrackingId: { $regex: query.search, $options: 'i' } },
      { restaurantNameHint: { $regex: query.search, $options: 'i' } },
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
    if (req.body.accountStatus === 'ACTIVE') {
      user.emailVerified = true;
      user.adminReviewStatus = 'APPROVED';
      user.reviewedAt = new Date();
      user.reviewedBy = new mongoose.Types.ObjectId(req.auth!.userId);
    } else if (req.body.accountStatus === 'REJECTED') {
      user.emailVerified = false;
      user.adminReviewStatus = 'REJECTED';
      user.adminReviewNote = req.body.reason ?? user.adminReviewNote;
      user.reviewedAt = new Date();
      user.reviewedBy = new mongoose.Types.ObjectId(req.auth!.userId);
    }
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

export const reviewOwnerRegistration = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userObjectId = assertValidObjectId(String(req.params.id), 'user ID');
    const user = await User.findById(userObjectId);

    if (!user) {
      throw new AppError('User not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
    }

    if (user.isSuperAdmin) {
      throw new AppError(
        'Super Admin accounts cannot be reviewed through this endpoint',
        HTTP_STATUS.FORBIDDEN,
        'FORBIDDEN'
      );
    }

    const { decision, note } = req.body as { decision: 'APPROVE' | 'REJECT'; note?: string };
    const previousStatus = user.accountStatus;

    if (decision === 'APPROVE') {
      user.accountStatus = 'ACTIVE';
      user.emailVerified = true;
      user.adminReviewStatus = 'APPROVED';
      user.adminReviewNote = note?.trim() || undefined;
    } else {
      user.accountStatus = 'REJECTED';
      user.emailVerified = false;
      user.adminReviewStatus = 'REJECTED';
      user.adminReviewNote = note?.trim() || 'Registration request declined by platform admin.';
      await RefreshSession.updateMany(
        { userId: user._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), revokedReason: 'REGISTRATION_REJECTED_BY_ADMIN' } }
      );
    }

    user.reviewedAt = new Date();
    user.reviewedBy = new mongoose.Types.ObjectId(req.auth!.userId);
    await user.save();

    await emailService.sendAccountStatusNotification({
      to: user.email,
      name: user.name,
      subject:
        decision === 'APPROVE'
          ? 'Your Smart Restaurant OS account is approved!'
          : 'Update on your Smart Restaurant OS registration request',
      statusMessage:
        decision === 'APPROVE'
          ? `Your restaurant owner account (${user.registrationTrackingId ?? user.email}) has been verified and approved by admin. You can now sign in and set up your restaurant.`
          : `Your registration request (${user.registrationTrackingId ?? user.email}) was rejected. ${user.adminReviewNote ?? ''}`,
    });

    await auditService.record({
      actorUserId: req.auth!.userId,
      action:
        decision === 'APPROVE'
          ? 'admin.user_registration_approved'
          : 'admin.user_registration_rejected',
      targetType: 'User',
      targetId: user._id,
      metadata: {
        previousStatus,
        newStatus: user.accountStatus,
        trackingId: user.registrationTrackingId,
        note: user.adminReviewNote,
        ipAddress: req.ip,
      },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message:
        decision === 'APPROVE'
          ? 'Restaurant account approved and ready for login.'
          : 'Restaurant registration request rejected.',
      data: serializeUser(user),
    });
  }
);

export const createPlanSchema = z.object({
  code: z.enum(ACTIVE_PAID_PLAN_CODES),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(300).optional(),
  amount: z.coerce.number().min(1),
  currency: z.literal('INR').default('INR'),
  features: z.array(z.string().trim().min(1)).default([]),
  isActive: z.boolean().default(true),
});

export const updatePlanSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().min(2).max(300).optional(),
  amount: z.coerce.number().min(1).optional(),
  isActive: z.boolean().optional(),
  features: z.array(z.string().trim().min(1)).optional(),
});

export const updateTrialConfigSchema = z.object({
  enabled: z.boolean().optional(),
  durationDays: z.coerce.number().int().min(1).max(365).optional(),
});

export const assignSubscriptionSchema = z.object({
  restaurantId: z.string().trim().min(1),
  planCode: z.enum(SUBSCRIPTION_PLAN_CODES),
  billingCycle: z.enum(BILLING_CYCLES).optional(),
  status: z.enum(SAAS_SUBSCRIPTION_STATUSES).default('ACTIVE'),
  startDate: z.string().trim().optional(),
  endDate: z.string().trim().optional(),
  notes: z.string().trim().max(400).optional(),
});

export const extendSubscriptionSchema = z.object({
  extraDays: z.coerce.number().int().min(1).max(3650),
  reason: z.string().trim().min(3).max(300),
});

export const cancelSubscriptionAdminSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});

export const updatePlatformSettingsSchema = z.object({
  defaultTrialDays: z.coerce.number().int().min(1).max(365).optional(),
  gracePeriodDays: z.coerce.number().int().min(0).max(90).optional(),
  maintenanceMode: z.boolean().optional(),
  supportEmail: z.string().trim().email().optional(),
  allowSelfServiceRegistration: z.boolean().optional(),
});

export const adminAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  action: z.string().trim().optional(),
  restaurantId: z.string().trim().optional(),
});

export const listPlans = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const [plans, comparison, freeTrialConfig] = await Promise.all([
    subscriptionService.ensureInrPlans(),
    subscriptionService.getPlanComparison(),
    subscriptionService.getFreeTrialConfig(),
  ]);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'INR subscription plans fetched successfully.',
    data: plans.map(serializeSubscriptionPlan),
    meta: {
      currency: 'INR',
      comparison,
      freeTrialConfig,
    },
  });
});

export const upsertOrCreatePlan = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const amount = Number(req.body.amount);
    const amountPaise = Math.round(amount * 100);
    const isSixMonths = req.body.code === 'SIX_MONTHS';
    const billingDurationMonths = isSixMonths ? 6 : 1;
    const effectiveMonthlyAmount = isSixMonths ? Math.round(amount / 6) : amount;

    const plan = await SubscriptionPlan.findOneAndUpdate(
      { code: req.body.code },
      {
        $set: {
          name: req.body.name,
          description: req.body.description,
          amount,
          amountPaise,
          effectiveMonthlyAmount,
          effectiveMonthlyPaise: Math.round(effectiveMonthlyAmount * 100),
          billingDurationMonths,
          billingInterval: isSixMonths ? 'SIX_MONTHS' : 'MONTHLY',
          monthlyPrice: effectiveMonthlyAmount,
          yearlyPrice: isSixMonths ? amount : amount * 12,
          currency: 'INR',
          isBestValue: isSixMonths,
          features: req.body.features ?? [],
          isActive: req.body.isActive ?? true,
        },
      },
      { upsert: true, new: true }
    );

    await auditService.record({
      actorUserId: req.auth!.userId,
      action: 'admin.plan_upserted',
      targetType: 'SubscriptionPlan',
      targetId: plan._id,
      metadata: { code: plan.code, amount: plan.amount, amountPaise: plan.amountPaise, currency: 'INR' },
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Subscription plan saved successfully.',
      data: serializeSubscriptionPlan(plan),
    });
  }
);

export const updatePlan = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const planId = assertValidObjectId(String(req.params.id), 'plan ID');
  const existing = await SubscriptionPlan.findById(planId);
  if (!existing) {
    throw new AppError('Subscription plan not found', HTTP_STATUS.NOT_FOUND, 'PLAN_NOT_FOUND');
  }

  const updateSet: Record<string, unknown> = {};
  if (req.body.name !== undefined) updateSet.name = req.body.name;
  if (req.body.description !== undefined) updateSet.description = req.body.description;
  if (req.body.isActive !== undefined) updateSet.isActive = req.body.isActive;
  if (req.body.features !== undefined) updateSet.features = req.body.features;
  if (req.body.amount !== undefined) {
    const amount = Number(req.body.amount);
    const months = existing.billingDurationMonths || (existing.code === 'SIX_MONTHS' ? 6 : 1);
    const effective = months > 0 ? Math.round(amount / months) : amount;
    updateSet.amount = amount;
    updateSet.amountPaise = Math.round(amount * 100);
    updateSet.effectiveMonthlyAmount = effective;
    updateSet.effectiveMonthlyPaise = Math.round(effective * 100);
    updateSet.monthlyPrice = effective;
    updateSet.yearlyPrice = existing.code === 'SIX_MONTHS' ? amount : amount * 12;
  }
  updateSet.currency = 'INR';

  const plan = await SubscriptionPlan.findByIdAndUpdate(planId, { $set: updateSet }, { new: true });

  await auditService.record({
    actorUserId: req.auth!.userId,
    action: 'admin.plan_updated',
    targetType: 'SubscriptionPlan',
    targetId: existing._id,
    metadata: { code: existing.code, updated: updateSet },
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Subscription plan updated successfully.',
    data: serializeSubscriptionPlan(plan!),
  });
});

export const getTrialConfig = asyncHandler(async (_req: Request, res: Response): Promise<void> => {
  const config = await subscriptionService.getFreeTrialConfig();
  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Free trial configuration fetched successfully.',
    data: config,
  });
});

export const updateTrialConfig = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const config = await subscriptionService.updateFreeTrialConfig({
      enabled: req.body.enabled,
      durationDays: req.body.durationDays,
      actorUserId: req.auth!.userId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Free trial configuration updated successfully.',
      data: config,
    });
  }
);

export const listSubscriptions = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const status = req.query.status ? String(req.query.status) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const expiringWithinDays = req.query.expiringWithinDays
      ? Number(req.query.expiringWithinDays)
      : undefined;

    const data = await subscriptionService.listAdminSubscriptions({
      status,
      search,
      expiringWithinDays: Number.isFinite(expiringWithinDays) ? expiringWithinDays : undefined,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Subscriptions fetched successfully.',
      data,
    });
  }
);

export const assignRestaurantSubscription = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restObjId = assertValidObjectId(req.body.restaurantId, 'restaurantId');
    const subscription = await subscriptionService.assignManualSubscription({
      restaurantId: restObjId.toString(),
      planCode: req.body.planCode,
      status: req.body.status,
      startDate: req.body.startDate ? new Date(req.body.startDate) : undefined,
      endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
      notes: req.body.notes,
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Assigned ${subscription.planName} (${subscription.status}) successfully.`,
      data: {
        id: subscription._id.toString(),
        restaurantId: subscription.restaurantId.toString(),
        planCode: subscription.planCode,
        planName: subscription.planName,
        amount: subscription.amount,
        amountPaise: subscription.amountPaise,
        currency: subscription.currency,
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        startDate: subscription.startDate,
        expiryDate: subscription.expiryDate ?? subscription.endDate,
        endDate: subscription.endDate,
      },
    });
  }
);

export const extendTrialSubscription = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restObjId = assertValidObjectId(String(req.params.restaurantId), 'restaurantId');
    const sub = await subscriptionService.extendTrial({
      restaurantId: restObjId.toString(),
      extraDays: Number(req.body.extraDays),
      reason: String(req.body.reason),
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Free trial extended by ${req.body.extraDays} day(s).`,
      data: sub,
    });
  }
);

export const extendPaidSubscriptionAdmin = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restObjId = assertValidObjectId(String(req.params.restaurantId), 'restaurantId');
    const sub = await subscriptionService.extendPaidSubscription({
      restaurantId: restObjId.toString(),
      extraDays: Number(req.body.extraDays),
      reason: String(req.body.reason),
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Subscription extended by ${req.body.extraDays} day(s).`,
      data: sub,
    });
  }
);

export const cancelRestaurantSubscription = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restObjId = assertValidObjectId(String(req.params.restaurantId), 'restaurantId');
    const sub = await subscriptionService.cancelSubscription({
      restaurantId: restObjId.toString(),
      reason: String(req.body.reason),
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Subscription cancelled.',
      data: sub,
    });
  }
);

export const listSubscriptionPayments = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 20)));
    const status = req.query.status ? String(req.query.status) : undefined;
    const planCode = req.query.planCode ? String(req.query.planCode) : undefined;
    const search = req.query.search ? String(req.query.search) : undefined;
    const fromDate = req.query.fromDate ? String(req.query.fromDate) : undefined;
    const toDate = req.query.toDate ? String(req.query.toDate) : undefined;

    const result = await subscriptionService.listAdminSubscriptionPayments({
      page,
      limit,
      status,
      planCode,
      search,
      fromDate,
      toDate,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Subscription payments fetched successfully.',
      data: result.items,
      meta: {
        ...result.meta,
        totalCollectedInr: result.totalCollectedInr,
        totalCollectedPaise: result.totalCollectedPaise,
        analytics: result.analytics,
      },
    });
  }
);

export const reconcileSubscriptionPaymentsAdmin = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantId = req.body?.restaurantId ? String(req.body.restaurantId) : undefined;
    const summary = await subscriptionService.reconcilePendingSubscriptionPayments({
      restaurantId,
      limit: 50,
    });

    await auditService.record({
      actorUserId: req.auth!.userId,
      action: 'admin.subscription_payments_reconciled',
      targetType: 'SubscriptionPayment',
      metadata: summary,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Reconciliation checked ${summary.checked} pending transaction(s) and verified ${summary.reconciled}.`,
      data: summary,
    });
  }
);

export const listAdminAuditLogs = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      page?: number;
      limit?: number;
      action?: string;
      restaurantId?: string;
    };

    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (query.action) filter.action = { $regex: query.action, $options: 'i' };
    if (query.restaurantId) {
      filter.restaurantId = assertValidObjectId(query.restaurantId, 'restaurantId');
    }

    const [items, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('actorUserId', 'name email role')
        .populate('restaurantId', 'name slug')
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Audit logs fetched successfully.',
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  }
);

export const getPlatformSettings = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const settings = await entitlementService.getOrCreatePlatformSettings();

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform settings loaded.',
      data: settings,
    });
  }
);

export const updatePlatformSettings = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const current = await entitlementService.getOrCreatePlatformSettings();
    if (req.body.defaultTrialDays !== undefined) current.defaultTrialDays = req.body.defaultTrialDays;
    if (req.body.gracePeriodDays !== undefined) current.gracePeriodDays = req.body.gracePeriodDays;
    if (req.body.maintenanceMode !== undefined) current.maintenanceMode = req.body.maintenanceMode;
    if (req.body.supportEmail !== undefined) current.supportEmail = req.body.supportEmail;
    if (req.body.allowSelfServiceRegistration !== undefined) {
      current.allowSelfServiceRegistration = req.body.allowSelfServiceRegistration;
    }
    await current.save();

    await auditService.record({
      actorUserId: req.auth!.userId,
      action: 'admin.platform_settings_updated',
      targetType: 'PlatformSettings',
      targetId: current._id,
      metadata: req.body,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform settings updated successfully.',
      data: current,
    });
  }
);

export const createAdminRestaurantSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(7).max(25),
  restaurantType: z.string().trim().min(2).max(80).default('Casual Dining'),
  street: z.string().trim().min(2).max(200),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(2).max(30),
  country: z.string().trim().min(2).max(100).default('India'),
  ownerName: z.string().trim().min(2).max(120),
  ownerEmail: z.string().trim().email(),
  ownerPassword: z.string().min(8).optional(),
  planCode: z.enum(SUBSCRIPTION_PLAN_CODES).default('TRIAL'),
});

export const updateAdminOnboardingSchema = z.object({
  onboardingStatus: z.enum(['COMPLETED', 'INCOMPLETE']),
  restaurantStatus: z.enum(['ACTIVE', 'SUSPENDED', 'INACTIVE']).optional(),
  reason: z.string().trim().max(300).optional(),
});

export const adminFinanceQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.string().trim().optional(),
  paymentStatus: z.string().trim().optional(),
  provider: z.string().trim().optional(),
  restaurantId: z.string().trim().optional(),
});

export const testEmailSchema = z.object({
  toEmail: z.string().trim().email(),
});

export const createRestaurantByAdmin = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const data = await adminService.createRestaurantByAdmin({
      actorUserId: req.auth!.userId,
      ...req.body,
    });
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: `Restaurant "${data.name}" provisioned successfully.`,
      data,
    });
  }
);

export const updateRestaurantOnboarding = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const data = await adminService.updateRestaurantOnboarding({
      actorUserId: req.auth!.userId,
      restaurantId: String(req.params.id),
      onboardingStatus: req.body.onboardingStatus,
      restaurantStatus: req.body.restaurantStatus,
      reason: req.body.reason,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Restaurant onboarding updated to ${data.onboardingStatus}.`,
      data,
    });
  }
);

export const getPlatformAnalytics = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const rawRange = String(req.query.range ?? '30d');
    const range = rawRange === '7d' || rawRange === '90d' ? rawRange : '30d';
    const data = await adminService.getPlatformAnalytics(range);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform analytics loaded.',
      data,
    });
  }
);

export const listPlatformInvoices = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const q = (res.locals.validated?.query ?? {}) as {
      page?: number;
      limit?: number;
      status?: string;
      paymentStatus?: string;
      restaurantId?: string;
    };
    const result = await adminService.listPlatformBills({
      page: q.page ?? 1,
      limit: q.limit ?? 25,
      status: q.status,
      paymentStatus: q.paymentStatus,
      restaurantId: q.restaurantId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform invoices fetched successfully.',
      data: result.items,
      meta: result.meta,
    });
  }
);

export const listPlatformPayments = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const q = (res.locals.validated?.query ?? {}) as {
      page?: number;
      limit?: number;
      provider?: string;
      status?: string;
      restaurantId?: string;
    };
    const result = await adminService.listPlatformPayments({
      page: q.page ?? 1,
      limit: q.limit ?? 25,
      provider: q.provider,
      status: q.status,
      restaurantId: q.restaurantId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform payments fetched successfully.',
      data: result.items,
      meta: result.meta,
    });
  }
);

export const getRolesMatrix = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const data = await adminService.getRolesMatrix();
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Roles and permissions matrix loaded.',
      data,
    });
  }
);

export const getIntegrationsStatus = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const data = await adminService.getIntegrationsStatus();
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Integrations status loaded.',
      data,
    });
  }
);

export const sendIntegrationTestEmail = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const data = await adminService.sendIntegrationTestEmail({
      actorUserId: req.auth!.userId,
      toEmail: req.body.toEmail,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Test email processed (${data.mode}).`,
      data,
    });
  }
);

export const getNotificationsCenter = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const data = await adminService.getNotificationsCenter();
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Platform notification center loaded.',
      data,
    });
  }
);

export const getSystemHealthTelemetry = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const data = await adminService.getSystemHealthTelemetry();
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'System health telemetry loaded.',
      data,
    });
  }
);

export const reviewDeletionRequestSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: z.string().trim().max(500).optional(),
});

export const listDeletionRequestsAdmin = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const status = req.query.status ? String(req.query.status) : undefined;
    const items = await accountDeletionService.listDeletionRequestsForAdmin(status);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Account deletion requests fetched successfully.',
      data: items,
    });
  }
);

export const reviewDeletionRequestAdmin = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await accountDeletionService.reviewDeletionRequestByAdmin({
      requestId: String(req.params.id),
      actorUserId: req.auth!.userId,
      decision: req.body.decision,
      note: req.body.note,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message:
        req.body.decision === 'APPROVE'
          ? 'Deletion request approved and all restaurant/owner data has been permanently deleted.'
          : 'Deletion request declined.',
      data: result,
    });
  }
);
