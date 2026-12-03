import { Request, Response } from 'express';
import { z } from 'zod';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AuditLog } from '../../models/auditLog.model';
import { RefreshSession } from '../../models/refreshSession.model';
import { RESTAURANT_STATUSES, Restaurant } from '../../models/restaurant.model';
import { BILLING_CYCLES, SAAS_SUBSCRIPTION_STATUSES, Subscription } from '../../models/subscription.model';
import { SUBSCRIPTION_PLAN_CODES, SubscriptionPlan } from '../../models/subscriptionPlan.model';
import { ACCOUNT_STATUSES, IUser, User } from '../../models/user.model';
import { auditService } from '../../services/audit.service';
import { emailService } from '../../services/email.service';
import { entitlementService } from '../../services/entitlement.service';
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

export const createPlanSchema = z.object({
  code: z.enum(SUBSCRIPTION_PLAN_CODES),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(300),
  monthlyPrice: z.coerce.number().min(0),
  yearlyPrice: z.coerce.number().min(0),
  currency: z.string().trim().min(3).max(6).default('USD'),
  limits: z.object({
    maxTables: z.coerce.number().int().min(1),
    maxMenuItems: z.coerce.number().int().min(1),
    maxStaffAccounts: z.coerce.number().int().min(1),
    maxBranches: z.coerce.number().int().min(1).optional(),
    maxMonthlyOrders: z.coerce.number().int().min(1).optional(),
    analyticsEnabled: z.boolean().optional(),
    onlinePaymentsEnabled: z.boolean().optional(),
  }),
  features: z.array(z.string().trim().min(1)).default([]),
  isActive: z.boolean().default(true),
});

export const updatePlanSchema = createPlanSchema.partial();

export const assignSubscriptionSchema = z.object({
  restaurantId: z.string().trim().min(1),
  planCode: z.enum(SUBSCRIPTION_PLAN_CODES),
  billingCycle: z.enum(BILLING_CYCLES).default('MONTHLY'),
  status: z.enum(SAAS_SUBSCRIPTION_STATUSES).default('ACTIVE'),
  endDate: z.string().trim().optional(),
  gracePeriodDays: z.coerce.number().int().min(0).max(90).default(7),
  notes: z.string().trim().max(400).optional(),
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
  await entitlementService.ensureDefaultPlans();
  const plans = await SubscriptionPlan.find().sort({ monthlyPrice: 1 }).lean();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Subscription plans fetched successfully.',
    data: plans.map((p) => ({
      id: p._id.toString(),
      code: p.code,
      name: p.name,
      description: p.description,
      monthlyPrice: p.monthlyPrice,
      yearlyPrice: p.yearlyPrice,
      currency: p.currency,
      limits: p.limits,
      features: p.features,
      isActive: p.isActive,
    })),
  });
});

export const upsertOrCreatePlan = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const plan = await SubscriptionPlan.findOneAndUpdate(
      { code: req.body.code },
      { $set: req.body },
      { upsert: true, new: true }
    );

    await auditService.record({
      actorUserId: req.auth!.userId,
      action: 'admin.plan_upserted',
      targetType: 'SubscriptionPlan',
      targetId: plan._id,
      metadata: { code: plan.code, monthlyPrice: plan.monthlyPrice, limits: plan.limits },
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Subscription plan saved successfully.',
      data: {
        id: plan._id.toString(),
        code: plan.code,
        name: plan.name,
        description: plan.description,
        monthlyPrice: plan.monthlyPrice,
        yearlyPrice: plan.yearlyPrice,
        currency: plan.currency,
        limits: plan.limits,
        features: plan.features,
        isActive: plan.isActive,
      },
    });
  }
);

export const updatePlan = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const planId = assertValidObjectId(String(req.params.id), 'plan ID');
  const plan = await SubscriptionPlan.findByIdAndUpdate(planId, { $set: req.body }, { new: true });

  if (!plan) {
    throw new AppError('Subscription plan not found', HTTP_STATUS.NOT_FOUND, 'PLAN_NOT_FOUND');
  }

  await auditService.record({
    actorUserId: req.auth!.userId,
    action: 'admin.plan_updated',
    targetType: 'SubscriptionPlan',
    targetId: plan._id,
    metadata: { code: plan.code, limits: plan.limits },
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Subscription plan updated successfully.',
    data: {
      id: plan._id.toString(),
      code: plan.code,
      name: plan.name,
      description: plan.description,
      monthlyPrice: plan.monthlyPrice,
      yearlyPrice: plan.yearlyPrice,
      currency: plan.currency,
      limits: plan.limits,
      features: plan.features,
      isActive: plan.isActive,
    },
  });
});

export const listSubscriptions = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    await entitlementService.ensureDefaultPlans();
    const subscriptions = await Subscription.find()
      .populate('restaurantId', 'name slug status')
      .populate('planId', 'code name monthlyPrice yearlyPrice limits')
      .sort({ updatedAt: -1 })
      .limit(100)
      .lean();

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Subscriptions fetched successfully.',
      data: subscriptions.map((s) => ({
        id: s._id.toString(),
        restaurantId: s.restaurantId,
        planId: s.planId,
        planCode: s.planCode,
        billingCycle: s.billingCycle,
        status: s.status,
        startDate: s.startDate,
        endDate: s.endDate,
        gracePeriodEndsAt: s.gracePeriodEndsAt,
        notes: s.notes ?? null,
        updatedAt: s.updatedAt,
      })),
    });
  }
);

export const assignRestaurantSubscription = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    await entitlementService.ensureDefaultPlans();
    const restObjId = assertValidObjectId(req.body.restaurantId, 'restaurantId');
    const [restaurant, plan] = await Promise.all([
      Restaurant.findById(restObjId),
      SubscriptionPlan.findOne({ code: req.body.planCode }),
    ]);

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }
    if (!plan) {
      throw new AppError('Subscription plan not found', HTTP_STATUS.NOT_FOUND, 'PLAN_NOT_FOUND');
    }

    const startDate = new Date();
    const endDate = req.body.endDate
      ? new Date(req.body.endDate)
      : new Date(
          startDate.getTime() +
            (req.body.billingCycle === 'YEARLY' ? 365 : 30) * 24 * 60 * 60 * 1000
        );
    const gracePeriodEndsAt = new Date(
      endDate.getTime() + (req.body.gracePeriodDays ?? 7) * 24 * 60 * 60 * 1000
    );

    const subscription = await Subscription.findOneAndUpdate(
      { restaurantId: restObjId },
      {
        $set: {
          planId: plan._id,
          planCode: plan.code,
          billingCycle: req.body.billingCycle,
          status: req.body.status,
          startDate,
          endDate,
          gracePeriodEndsAt,
          assignedBy: req.auth!.userId,
          notes: req.body.notes,
        },
      },
      { upsert: true, new: true }
    );

    // Sync lightweight Restaurant.subscription summary safely
    restaurant.subscription = {
      plan: plan.code,
      status:
        req.body.status === 'ACTIVE'
          ? 'ACTIVE'
          : req.body.status === 'TRIALING'
            ? 'TRIALING'
            : 'CANCELLED',
      startDate,
      expiryDate: endDate,
    };
    await restaurant.save();

    await auditService.record({
      actorUserId: req.auth!.userId,
      restaurantId: restObjId,
      action: 'admin.subscription_assigned',
      targetType: 'Subscription',
      targetId: subscription._id,
      metadata: {
        planCode: plan.code,
        status: subscription.status,
        endDate,
      },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Assigned ${plan.name} plan (${subscription.status}) to ${restaurant.name}.`,
      data: {
        id: subscription._id.toString(),
        restaurantId: restaurant._id.toString(),
        planCode: subscription.planCode,
        status: subscription.status,
        billingCycle: subscription.billingCycle,
        endDate: subscription.endDate,
        gracePeriodEndsAt: subscription.gracePeriodEndsAt,
      },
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
