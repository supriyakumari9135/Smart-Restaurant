import mongoose from 'mongoose';
import os from 'os';
import { getDatabaseStatus } from '../../config/database';
import { env } from '../../config/env';
import { getSocketServer } from '../../config/socket';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../../constants/permissions';
import { USER_ROLES } from '../../constants/roles';
import { AuditLog } from '../../models/auditLog.model';
import { Bill } from '../../models/bill.model';
import { Notification } from '../../models/notification.model';
import { Order } from '../../models/order.model';
import { Payment } from '../../models/payment.model';
import { IUser, User } from '../../models/user.model';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { Subscription } from '../../models/subscription.model';
import { SubscriptionPlan, SubscriptionPlanCode } from '../../models/subscriptionPlan.model';
import { auditService } from '../../services/audit.service';
import { emailService } from '../../services/email.service';
import { entitlementService } from '../../services/entitlement.service';
import { addDays, addMonths, subscriptionService } from '../../services/subscription.service';
import { paymentProviderService } from '../../services/paymentProvider.service';
import { AppError } from '../../utils/AppError';
import { hashPassword } from '../../utils/password';
import { assertValidObjectId } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';

function toRestaurantSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function generateUniqueSlug(name: string): Promise<string> {
  const base = toRestaurantSlug(name) || `restaurant-${Date.now()}`;
  let candidate = base;
  let counter = 1;
  while (await Restaurant.exists({ slug: candidate })) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

export const adminService = {
  async getDashboardOverview(range: 'today' | '7d' | '30d' | '6m' | 'all' = '30d') {
    await entitlementService.ensureDefaultPlans();

    const now = new Date();
    const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    let rangeStart: Date | undefined;
    if (range === 'today') {
      rangeStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    } else if (range === '7d') {
      rangeStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (range === '30d') {
      rangeStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    } else if (range === '6m') {
      rangeStart = sixMonthsAgo;
    }

    const createdAtFilter = rangeStart ? { createdAt: { $gte: rangeStart } } : {};

    const [
      totalRestaurants,
      activeRestaurants,
      suspendedRestaurants,
      pendingOnboardingRestaurants,
      totalUsers,
      activeUsers,
      suspendedUsers,
      totalMemberships,
      activePaidSubscriptions,
      revenueAgg,
      restaurantGrowthAgg,
      userGrowthAgg,
      paymentGrowthAgg,
      planDistAgg,
      recentRestaurants,
      recentAuditLogs,
      totalOrders,
    ] = await Promise.all([
      Restaurant.countDocuments(),
      Restaurant.countDocuments({ status: 'ACTIVE' }),
      Restaurant.countDocuments({ status: 'SUSPENDED' }),
      Restaurant.countDocuments({ onboardingStatus: 'INCOMPLETE' }),
      User.countDocuments({ isSuperAdmin: false }),
      User.countDocuments({ isSuperAdmin: false, accountStatus: 'ACTIVE' }),
      User.countDocuments({ isSuperAdmin: false, accountStatus: 'SUSPENDED' }),
      RestaurantMembership.countDocuments({ status: 'ACTIVE' }),
      Subscription.countDocuments({ status: 'ACTIVE' }),
      Payment.aggregate<{ _id: null; collected: number; grossCount: number }>([
        {
          $match: {
            ...createdAtFilter,
            status: { $in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          },
        },
        {
          $group: {
            _id: null,
            collected: { $sum: { $subtract: ['$amount', '$refundedAmount'] } },
            grossCount: { $sum: 1 },
          },
        },
      ]),
      Restaurant.aggregate<{ _id: string; count: number }>([
        { $match: { createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate<{ _id: string; count: number }>([
        { $match: { isSuperAdmin: false, createdAt: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Payment.aggregate<{ _id: string; revenue: number }>([
        {
          $match: {
            createdAt: { $gte: sixMonthsAgo },
            status: { $in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
            revenue: { $sum: { $subtract: ['$amount', '$refundedAmount'] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Restaurant.aggregate<{ _id: string; count: number }>([
        {
          $group: {
            _id: { $ifNull: ['$subscription.plan', 'TRIAL'] },
            count: { $sum: 1 },
          },
        },
      ]),
      Restaurant.find()
        .populate<{ ownerId: IUser | null }>('ownerId', 'name email')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
      AuditLog.find()
        .populate<{ actorUserId: { name?: string; email?: string } | null }>(
          'actorUserId',
          'name email'
        )
        .populate<{ restaurantId: { name?: string; slug?: string } | null }>(
          'restaurantId',
          'name slug'
        )
        .sort({ timestamp: -1 })
        .limit(8)
        .lean(),
      Order.countDocuments(createdAtFilter),
    ]);

    // Build chronological 6-month chart buckets
    const monthBuckets: { monthKey: string; label: string; restaurants: number; users: number; revenue: number }[] = [];
    const restMap = new Map(restaurantGrowthAgg.map((r) => [r._id, r.count]));
    const userMap = new Map(userGrowthAgg.map((u) => [u._id, u.count]));
    const revMap = new Map(paymentGrowthAgg.map((p) => [p._id, Number(p.revenue.toFixed(2))]));

    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
      monthBuckets.push({
        monthKey: key,
        label,
        restaurants: restMap.get(key) ?? 0,
        users: userMap.get(key) ?? 0,
        revenue: revMap.get(key) ?? 0,
      });
    }

    const planCodes: SubscriptionPlanCode[] = ['TRIAL', 'MONTHLY', 'SIX_MONTHS'];
    const planCountMap = new Map(planDistAgg.map((p) => [p._id, p.count]));
    const denom = Math.max(1, totalRestaurants);
    const planDistribution = planCodes.map((code) => {
      const count = planCountMap.get(code) ?? 0;
      return {
        planCode: code,
        count,
        percentage: Math.round((count / denom) * 100),
      };
    });

    return {
      range,
      metrics: {
        totalRestaurants,
        activeRestaurants,
        suspendedRestaurants,
        pendingOnboardingRestaurants,
        totalUsers,
        activeUsers,
        suspendedUsers,
        totalMemberships,
        activePaidSubscriptions,
        platformRevenue: Number((revenueAgg[0]?.collected ?? 0).toFixed(2)),
        totalOrders,
      },
      growthSeries: monthBuckets,
      planDistribution,
      recentRestaurants: recentRestaurants.map((r) => ({
        id: r._id.toString(),
        name: r.name,
        slug: r.slug,
        logo: r.logo ?? r.branding?.logoUrl ?? null,
        restaurantType: r.restaurantType,
        status: r.status,
        onboardingStatus: r.onboardingStatus,
        plan: r.subscription?.plan ?? 'TRIAL',
        ownerName: r.ownerId?.name ?? '—',
        ownerEmail: r.ownerId?.email ?? r.email,
        createdAt: r.createdAt,
      })),
      recentAuditLogs,
    };
  },

  async createRestaurantByAdmin(params: {
    actorUserId: string;
    name: string;
    email: string;
    phone: string;
    restaurantType: string;
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword?: string;
    planCode: SubscriptionPlanCode;
  }) {
    await entitlementService.ensureDefaultPlans();
    const normalizedOwnerEmail = params.ownerEmail.trim().toLowerCase();

    const result = await runInTransaction(async (session) => {
      let owner = await User.findOne({ normalizedEmail: normalizedOwnerEmail }).session(session);
      if (owner?.isSuperAdmin) {
        throw new AppError(
          'Super Admin accounts cannot be assigned as restaurant owners',
          HTTP_STATUS.BAD_REQUEST,
          'CANNOT_ASSIGN_SUPER_ADMIN'
        );
      }

      if (!owner) {
        if (!params.ownerPassword || params.ownerPassword.length < 8) {
          throw new AppError(
            'A password (min 8 chars) is required when provisioning a new owner account',
            HTTP_STATUS.BAD_REQUEST,
            'OWNER_PASSWORD_REQUIRED'
          );
        }
        const passwordHash = await hashPassword(params.ownerPassword);
        const createdOwners = await User.create(
          [
            {
              name: params.ownerName.trim(),
              email: normalizedOwnerEmail,
              normalizedEmail: normalizedOwnerEmail,
              passwordHash,
              role: 'OWNER',
              isSuperAdmin: false,
              emailVerified: true,
              accountStatus: 'ACTIVE',
            },
          ],
          { session }
        );
        owner = createdOwners[0];
      }

      const plan = await SubscriptionPlan.findOne({ code: params.planCode }).session(session);
      const platformSettings = await subscriptionService.getOrCreatePlatformSettings();
      const slug = await generateUniqueSlug(params.name);
      const now = new Date();
      const isTrial = params.planCode === 'TRIAL';
      const durationMonths =
        params.planCode === 'SIX_MONTHS' ? 6 : params.planCode === 'MONTHLY' ? 1 : 0;
      const endDate = isTrial
        ? addDays(now, platformSettings.defaultTrialDays || 14)
        : addMonths(now, durationMonths || 1);
      const graceEndsAt = addDays(endDate, platformSettings.gracePeriodDays ?? 7);

      const restaurants = await Restaurant.create(
        [
          {
            name: params.name.trim(),
            displayName: params.name.trim(),
            slug,
            email: params.email.trim().toLowerCase(),
            phone: params.phone.trim(),
            restaurantType: params.restaurantType.trim(),
            address: {
              street: params.street.trim(),
              city: params.city.trim(),
              state: params.state.trim(),
              postalCode: params.postalCode.trim(),
              country: params.country.trim(),
            },
            ownerId: owner._id,
            status: 'ACTIVE',
            onboardingStatus: 'COMPLETED',
            subscription: {
              plan: params.planCode,
              status: params.planCode === 'TRIAL' ? 'TRIALING' : 'ACTIVE',
              startDate: now,
              expiryDate: endDate,
            },
          },
        ],
        { session }
      );
      const restaurant = restaurants[0];

      await RestaurantMembership.create(
        [
          {
            userId: owner._id,
            restaurantId: restaurant._id,
            role: 'OWNER',
            permissions: [...ROLE_PERMISSIONS.OWNER],
            status: 'ACTIVE',
            joinedAt: now,
          },
        ],
        { session }
      );

      await Subscription.create(
        [
          {
            restaurantId: restaurant._id,
            planId: plan?._id,
            planCode: params.planCode,
            planName:
              plan?.name ??
              (isTrial
                ? `Free Trial (${platformSettings.defaultTrialDays} Days)`
                : params.planCode === 'SIX_MONTHS'
                  ? '6-Month Plan'
                  : 'Monthly Plan'),
            amount: isTrial ? 0 : plan?.amount ?? (params.planCode === 'SIX_MONTHS' ? 1194 : 299),
            amountPaise:
              isTrial ? 0 : plan?.amountPaise ?? (params.planCode === 'SIX_MONTHS' ? 119400 : 29900),
            currency: 'INR',
            billingDurationMonths: durationMonths,
            billingCycle:
              params.planCode === 'SIX_MONTHS'
                ? 'SIX_MONTHS'
                : isTrial
                  ? 'TRIAL'
                  : 'MONTHLY',
            status: isTrial ? 'TRIALING' : 'ACTIVE',
            startDate: now,
            expiryDate: endDate,
            endDate,
            ...(isTrial ? { trialStartDate: now, trialEndDate: endDate } : {}),
            gracePeriodEndsAt: graceEndsAt,
            assignedBy: new mongoose.Types.ObjectId(params.actorUserId),
          },
        ],
        { session }
      );

      return { restaurant, owner };
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: result.restaurant._id,
      action: 'admin.restaurant_created',
      targetType: 'Restaurant',
      targetId: result.restaurant._id,
      metadata: {
        name: result.restaurant.name,
        slug: result.restaurant.slug,
        planCode: params.planCode,
        ownerEmail: result.owner.email,
      },
    });

    return {
      id: result.restaurant._id.toString(),
      name: result.restaurant.name,
      slug: result.restaurant.slug,
      status: result.restaurant.status,
      onboardingStatus: result.restaurant.onboardingStatus,
      plan: params.planCode,
    };
  },

  async updateRestaurantOnboarding(params: {
    actorUserId: string;
    restaurantId: string;
    onboardingStatus: 'COMPLETED' | 'INCOMPLETE';
    restaurantStatus?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
    reason?: string;
  }) {
    const restObjId = assertValidObjectId(params.restaurantId, 'restaurant ID');
    const restaurant = await Restaurant.findById(restObjId);
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const previousOnboarding = restaurant.onboardingStatus;
    restaurant.onboardingStatus = params.onboardingStatus;
    if (params.restaurantStatus) {
      restaurant.status = params.restaurantStatus;
    } else if (params.onboardingStatus === 'COMPLETED' && restaurant.status === 'INACTIVE') {
      restaurant.status = 'ACTIVE';
    }
    await restaurant.save();

    const owner = await User.findById(restaurant.ownerId).lean();
    if (owner) {
      await emailService.sendAccountStatusNotification({
        to: owner.email,
        name: owner.name,
        subject: `Restaurant onboarding ${params.onboardingStatus === 'COMPLETED' ? 'approved' : 'updated'}: ${restaurant.name}`,
        statusMessage: `Onboarding for "${restaurant.name}" was marked ${params.onboardingStatus}.${
          params.reason ? ` Note: ${params.reason}` : ''
        }`,
      });
    }

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurant._id,
      action: 'admin.restaurant_onboarding_updated',
      targetType: 'Restaurant',
      targetId: restaurant._id,
      metadata: {
        previousOnboarding,
        newOnboarding: restaurant.onboardingStatus,
        restaurantStatus: restaurant.status,
        reason: params.reason,
      },
    });

    return {
      id: restaurant._id.toString(),
      onboardingStatus: restaurant.onboardingStatus,
      status: restaurant.status,
    };
  },

  async getPlatformAnalytics(range: '7d' | '30d' | '90d' = '30d') {
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
    const startDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const [
      topRestaurantsAgg,
      orderStatusAgg,
      dailyPlatformAgg,
      paymentsSummaryAgg,
    ] = await Promise.all([
      Order.aggregate<{
        _id: mongoose.Types.ObjectId;
        orderCount: number;
        grossSales: number;
      }>([
        { $match: { createdAt: { $gte: startDate }, status: { $ne: 'CANCELLED' } } },
        {
          $group: {
            _id: '$restaurantId',
            orderCount: { $sum: 1 },
            grossSales: { $sum: '$totalAmount' },
          },
        },
        { $sort: { grossSales: -1 } },
        { $limit: 10 },
      ]),
      Order.aggregate<{ _id: string; count: number }>([
        { $match: { createdAt: { $gte: startDate } } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Payment.aggregate<{ _id: string; revenue: number; transactions: number }>([
        {
          $match: {
            createdAt: { $gte: startDate },
            status: { $in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: { $subtract: ['$amount', '$refundedAmount'] } },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Payment.aggregate<{ _id: string; totalAmount: number; count: number }>([
        {
          $match: {
            createdAt: { $gte: startDate },
            status: { $in: ['PAID', 'PARTIALLY_REFUNDED'] },
          },
        },
        {
          $group: {
            _id: '$provider',
            totalAmount: { $sum: { $subtract: ['$amount', '$refundedAmount'] } },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const restIds = topRestaurantsAgg.map((t) => t._id);
    const restDocs = await Restaurant.find({ _id: { $in: restIds } })
      .select('name slug status subscription')
      .lean();
    const restMap = new Map(restDocs.map((r) => [r._id.toString(), r]));

    return {
      range,
      topRestaurants: topRestaurantsAgg.map((t) => {
        const rest = restMap.get(t._id.toString());
        return {
          restaurantId: t._id.toString(),
          name: rest?.name ?? 'Unknown Restaurant',
          slug: rest?.slug ?? '',
          plan: rest?.subscription?.plan ?? 'TRIAL',
          orderCount: t.orderCount,
          grossSales: Number(t.grossSales.toFixed(2)),
        };
      }),
      orderStatusBreakdown: orderStatusAgg.map((o) => ({ status: o._id, count: o.count })),
      dailyRevenueSeries: dailyPlatformAgg.map((d) => ({
        date: d._id,
        revenue: Number(d.revenue.toFixed(2)),
        transactions: d.transactions,
      })),
      revenueByProvider: paymentsSummaryAgg.map((p) => ({
        provider: p._id,
        totalAmount: Number(p.totalAmount.toFixed(2)),
        count: p.count,
      })),
    };
  },

  async listPlatformBills(params: {
    page: number;
    limit: number;
    status?: string;
    paymentStatus?: string;
    restaurantId?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (params.status) filter.status = params.status;
    if (params.paymentStatus) filter.paymentStatus = params.paymentStatus;
    if (params.restaurantId) {
      filter.restaurantId = assertValidObjectId(params.restaurantId, 'restaurantId');
    }

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await Promise.all([
      Bill.find(filter)
        .populate('restaurantId', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      Bill.countDocuments(filter),
    ]);

    return {
      items: items.map((b) => ({
        id: b._id.toString(),
        billNumber: b.billNumber,
        restaurant: b.restaurantId,
        tableNumber: b.tableNumberSnapshot,
        subtotal: b.subtotal,
        taxAmount: b.taxAmount,
        serviceCharge: b.serviceCharge,
        totalAmount: b.totalAmount,
        paidAmount: b.paidAmount,
        currency: b.currency,
        status: b.status,
        paymentStatus: b.paymentStatus,
        createdAt: b.createdAt,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async listPlatformPayments(params: {
    page: number;
    limit: number;
    provider?: string;
    status?: string;
    restaurantId?: string;
  }) {
    const filter: Record<string, unknown> = {};
    if (params.provider) filter.provider = params.provider;
    if (params.status) filter.status = params.status;
    if (params.restaurantId) {
      filter.restaurantId = assertValidObjectId(params.restaurantId, 'restaurantId');
    }

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await Promise.all([
      Payment.find(filter)
        .populate('restaurantId', 'name slug')
        .populate('billId', 'billNumber')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .lean(),
      Payment.countDocuments(filter),
    ]);

    return {
      items: items.map((p) => ({
        id: p._id.toString(),
        restaurant: p.restaurantId,
        bill: p.billId,
        provider: p.provider,
        amount: p.amount,
        refundedAmount: p.refundedAmount,
        currency: p.currency,
        status: p.status,
        verifiedAt: p.verifiedAt ?? null,
        createdAt: p.createdAt,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async getRolesMatrix() {
    const [superAdminCount, membershipRoleAgg] = await Promise.all([
      User.countDocuments({ isSuperAdmin: true, accountStatus: 'ACTIVE' }),
      RestaurantMembership.aggregate<{ _id: string; count: number }>([
        { $match: { status: 'ACTIVE' } },
        { $group: { _id: '$role', count: { $sum: 1 } } },
      ]),
    ]);

    const roleCountMap = new Map(membershipRoleAgg.map((r) => [r._id, r.count]));
    const roles = [
      {
        role: USER_ROLES.SUPER_ADMIN,
        scope: 'Platform-Wide',
        description: 'Governs SaaS plans, tenants, platform users, audit logs & global config.',
        activeAccounts: superAdminCount,
        permissions: ROLE_PERMISSIONS[USER_ROLES.SUPER_ADMIN],
      },
      {
        role: USER_ROLES.OWNER,
        scope: 'Single / Multi-Venue Owner',
        description: 'Full control of restaurant profile, menu, tables, QR, staff, billing & reports.',
        activeAccounts: roleCountMap.get(USER_ROLES.OWNER) ?? 0,
        permissions: ROLE_PERMISSIONS[USER_ROLES.OWNER],
      },
      {
        role: USER_ROLES.MANAGER,
        scope: 'Configurable Restaurant Ops',
        description: 'Performs owner-assigned operations; permissions customizable per member.',
        activeAccounts: roleCountMap.get(USER_ROLES.MANAGER) ?? 0,
        permissions: ROLE_PERMISSIONS[USER_ROLES.MANAGER],
      },
      {
        role: USER_ROLES.KITCHEN,
        scope: 'Kitchen Display System',
        description: 'Receives live tickets, accepts orders, updates prep status, delays & notes.',
        activeAccounts: roleCountMap.get(USER_ROLES.KITCHEN) ?? 0,
        permissions: ROLE_PERMISSIONS[USER_ROLES.KITCHEN],
      },
      {
        role: USER_ROLES.WAITER,
        scope: 'Floor & Table Service',
        description: 'Handles assigned tables, guest service requests, serving queue & shift tasks.',
        activeAccounts: roleCountMap.get(USER_ROLES.WAITER) ?? 0,
        permissions: ROLE_PERMISSIONS[USER_ROLES.WAITER],
      },
      {
        role: 'CUSTOMER',
        scope: 'Public QR Dine-In Session',
        description: 'Scans table QR, browses menu, places orders, tracks progress, calls waiter, views bill & reviews without login.',
        activeAccounts: 0,
        permissions: ['qr:resolve', 'menu:public:read', 'orders:public:create', 'service-requests:public:create', 'reviews:public:create'],
      },
    ];

    return {
      allPermissions: Object.values(PERMISSIONS),
      roles,
    };
  },

  async getIntegrationsStatus() {
    const gatewayStatus = paymentProviderService.getGatewayConfigurationStatus();
    const io = getSocketServer();

    return {
      database: {
        name: 'MongoDB Atlas / Mongoose',
        status: getDatabaseStatus(),
        configured: Boolean(env.MONGODB_URI),
      },
      realtime: {
        name: 'Socket.IO WebSocket Engine',
        initialized: Boolean(io),
        connectedClients: io?.engine.clientsCount ?? 0,
      },
      mediaStorage: {
        name: 'Cloudinary Media CDN',
        configured: env.CLOUDINARY.IS_CONFIGURED,
        mode: env.CLOUDINARY.IS_CONFIGURED ? 'cloudinary' : 'placeholder',
      },
      emailDelivery: {
        name: 'Transactional Email (Nodemailer)',
        provider: env.EMAIL.PROVIDER,
        fromAddress: env.EMAIL.FROM,
        configured:
          env.EMAIL.PROVIDER === 'smtp' ? Boolean(env.EMAIL.API_KEY) : env.EMAIL.PROVIDER === 'preview',
      },
      payments: gatewayStatus,
    };
  },

  async sendIntegrationTestEmail(params: { actorUserId: string; toEmail: string }) {
    const result = await emailService.sendAccountStatusNotification({
      to: params.toEmail.trim().toLowerCase(),
      name: 'Platform Administrator',
      subject: 'Smart Restaurant OS — Integration Test Email',
      statusMessage: `Triggered at ${new Date().toISOString()} from Super Admin Integrations Console.`,
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      action: 'admin.test_email_sent',
      targetType: 'Integration',
      metadata: { toEmail: params.toEmail, mode: result.mode },
    });

    return result;
  },

  async getNotificationsCenter() {
    const notifications = await Notification.find()
      .populate('restaurantId', 'name slug')
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    return {
      notifications,
      devEmailPreviews: !env.IS_PRODUCTION ? emailService.getRecentDevPreviews() : [],
      emailProvider: env.EMAIL.PROVIDER,
    };
  },

  async getSystemHealthTelemetry() {
    const dbStatus = getDatabaseStatus();
    let dbLatencyMs: number | null = null;
    let dbReachable = false;

    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      const start = Date.now();
      try {
        await mongoose.connection.db.admin().ping();
        dbLatencyMs = Date.now() - start;
        dbReachable = true;
      } catch {
        dbReachable = false;
      }
    }

    const mem = process.memoryUsage();
    const io = getSocketServer();

    const [
      restaurantsCount,
      usersCount,
      ordersCount,
      billsCount,
      paymentsCount,
      auditLogsCount,
    ] = dbReachable
      ? await Promise.all([
          Restaurant.countDocuments(),
          User.countDocuments(),
          Order.countDocuments(),
          Bill.countDocuments(),
          Payment.countDocuments(),
          AuditLog.countDocuments(),
        ])
      : [0, 0, 0, 0, 0, 0];

    return {
      overallStatus: dbReachable ? 'HEALTHY' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        environment: env.NODE_ENV,
        platform: os.platform(),
        cpuCores: os.cpus().length,
        uptimeSeconds: Math.floor(process.uptime()),
        memory: {
          rssMb: Math.round(mem.rss / (1024 * 1024)),
          heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
          heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
        },
      },
      database: {
        status: dbStatus,
        reachable: dbReachable,
        latencyMs: dbLatencyMs,
      },
      realtime: {
        initialized: Boolean(io),
        connectedSockets: io?.engine.clientsCount ?? 0,
      },
      collections: {
        restaurants: restaurantsCount,
        users: usersCount,
        orders: ordersCount,
        bills: billsCount,
        payments: paymentsCount,
        auditLogs: auditLogsCount,
      },
    };
  },
};
