import mongoose from 'mongoose';
import { MenuCategory } from '../../models/menuCategory.model';
import { MenuItem } from '../../models/menuItem.model';
import { Order } from '../../models/order.model';
import { Payment } from '../../models/payment.model';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { RestaurantSettings } from '../../models/restaurantSettings.model';
import { Review } from '../../models/review.model';
import { ServiceRequest } from '../../models/serviceRequest.model';
import { Table } from '../../models/table.model';
import { TableSession } from '../../models/tableSession.model';
import { WiFiSettings } from '../../models/wifiSettings.model';
import { menuCacheService } from '../../services/menuCache.service';

export type AnalyticsRange = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

function resolveDateRange(params: {
  range: AnalyticsRange;
  startDate?: string;
  endDate?: string;
}): { start: Date; end: Date } {
  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (params.range === 'today') {
    return { start: startOfToday, end: now };
  }
  if (params.range === 'yesterday') {
    const start = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
    const end = new Date(startOfToday.getTime() - 1);
    return { start, end };
  }
  if (params.range === '30d') {
    return { start: new Date(startOfToday.getTime() - 29 * 24 * 60 * 60 * 1000), end: now };
  }
  if (params.range === 'custom' && params.startDate) {
    const parsedStart = new Date(params.startDate);
    const parsedEnd = params.endDate ? new Date(params.endDate) : now;
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      return { start: parsedStart, end: parsedEnd };
    }
  }
  return { start: new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000), end: now };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const analyticsService = {
  async getOverview(params: {
    restaurantId: string;
    range: AnalyticsRange;
    startDate?: string;
    endDate?: string;
  }) {
    const cacheKey = `analytics_overview:${params.restaurantId}:${params.range}:${params.startDate ?? ''}:${params.endDate ?? ''}`;
    const cached =
      menuCacheService.get<Awaited<ReturnType<typeof analyticsService.computeOverview>>>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await analyticsService.computeOverview(params);
    menuCacheService.set(params.restaurantId, cacheKey, result, 15_000);
    return result;
  },

  async computeOverview(params: {
    restaurantId: string;
    range: AnalyticsRange;
    startDate?: string;
    endDate?: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const { start, end } = resolveDateRange(params);

    const [
      restaurant,
      settings,
      ordersInRange,
      paymentsInRange,
      topItemsAgg,
      dailyRevenueAgg,
      dailyOrdersAgg,
      reviewAgg,
      activeTablesCount,
      occupiedTablesCount,
      activeSessionsCount,
      pendingServiceRequestsCount,
      categoriesCount,
      menuItemsCount,
      staffCount,
      wifiSettings,
    ] = await Promise.all([
      Restaurant.findById(restObjId).select('logo branding currency').lean(),
      RestaurantSettings.findOne({ restaurantId: restObjId }).select('general dining').lean(),
      Order.find({
        restaurantId: restObjId,
        createdAt: { $gte: start, $lte: end },
      })
        .select('orderNumber status paymentStatus subtotal totalAmount createdAt kitchen tableNumberSnapshot')
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find({
        restaurantId: restObjId,
        createdAt: { $gte: start, $lte: end },
        status: { $in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
      })
        .select('amount refundedAmount status provider createdAt')
        .lean(),
      Order.aggregate<{
        _id: string;
        itemName: string;
        quantitySold: number;
        grossSales: number;
      }>([
        {
          $match: {
            restaurantId: restObjId,
            createdAt: { $gte: start, $lte: end },
            status: { $ne: 'CANCELLED' },
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.menuItemId',
            itemName: { $first: '$items.itemName' },
            quantitySold: { $sum: '$items.quantity' },
            grossSales: { $sum: '$items.lineTotal' },
          },
        },
        { $sort: { quantitySold: -1, grossSales: -1 } },
        { $limit: 8 },
      ]),
      Payment.aggregate<{ _id: string; collectedRevenue: number }>([
        {
          $match: {
            restaurantId: restObjId,
            createdAt: { $gte: start, $lte: end },
            status: { $in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            collectedRevenue: { $sum: { $subtract: ['$amount', '$refundedAmount'] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate<{ _id: string; totalOrders: number; grossOrderValue: number }>([
        {
          $match: {
            restaurantId: restObjId,
            createdAt: { $gte: start, $lte: end },
            status: { $ne: 'CANCELLED' },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            totalOrders: { $sum: 1 },
            grossOrderValue: { $sum: '$totalAmount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Review.aggregate<{ _id: null; count: number; avgRating: number }>([
        { $match: { restaurantId: restObjId } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            avgRating: { $avg: '$overallRating' },
          },
        },
      ]),
      Table.countDocuments({ restaurantId: restObjId, isActive: true }),
      Table.countDocuments({ restaurantId: restObjId, isActive: true, status: 'OCCUPIED' }),
      TableSession.countDocuments({ restaurantId: restObjId, status: 'ACTIVE' }),
      ServiceRequest.countDocuments({
        restaurantId: restObjId,
        status: { $in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] },
      }),
      MenuCategory.countDocuments({ restaurantId: restObjId, isArchived: { $ne: true } }),
      MenuItem.countDocuments({ restaurantId: restObjId, isArchived: { $ne: true } }),
      RestaurantMembership.countDocuments({ restaurantId: restObjId, status: 'ACTIVE' }),
      WiFiSettings.findOne({ restaurantId: restObjId }).select('isEnabled networkName').lean(),
    ]);

    const nonCancelledOrders = ordersInRange.filter((o) => o.status !== 'CANCELLED');
    const cancelledOrdersCount = ordersInRange.filter((o) => o.status === 'CANCELLED').length;
    const unpaidOrdersValue = Number(
      nonCancelledOrders
        .filter((o) => o.paymentStatus !== 'PAID')
        .reduce((acc, o) => acc + o.totalAmount, 0)
        .toFixed(2)
    );
    const grossOrderValue = Number(
      nonCancelledOrders.reduce((acc, o) => acc + o.totalAmount, 0).toFixed(2)
    );

    const collectedPaidRevenue = Number(
      paymentsInRange
        .reduce((acc, p) => acc + Math.max(0, p.amount - (p.refundedAmount ?? 0)), 0)
        .toFixed(2)
    );

    const prepDurationsMinutes: number[] = [];
    for (const o of ordersInRange) {
      if (o.kitchen?.readyAt && o.createdAt) {
        const mins = (new Date(o.kitchen.readyAt).getTime() - new Date(o.createdAt).getTime()) / 60000;
        if (mins >= 0 && mins <= 300) {
          prepDurationsMinutes.push(mins);
        }
      }
    }

    const avgPrepMinutes =
      prepDurationsMinutes.length > 0
        ? Number(
            (
              prepDurationsMinutes.reduce((a, b) => a + b, 0) / prepDurationsMinutes.length
            ).toFixed(1)
          )
        : 0;

    // Merge daily orders + collected paid revenue by date string
    const dailyMap = new Map<
      string,
      { date: string; collectedRevenue: number; grossOrderValue: number; orderCount: number }
    >();
    for (const row of dailyOrdersAgg) {
      dailyMap.set(row._id, {
        date: row._id,
        collectedRevenue: 0,
        grossOrderValue: Number(row.grossOrderValue.toFixed(2)),
        orderCount: row.totalOrders,
      });
    }
    for (const row of dailyRevenueAgg) {
      const existing = dailyMap.get(row._id) ?? {
        date: row._id,
        collectedRevenue: 0,
        grossOrderValue: 0,
        orderCount: 0,
      };
      existing.collectedRevenue = Number(row.collectedRevenue.toFixed(2));
      dailyMap.set(row._id, existing);
    }

    const dailySeries = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const orderStatusBreakdown = {
      RECEIVED: ordersInRange.filter((o) => o.status === 'RECEIVED').length,
      PREPARING: ordersInRange.filter((o) => o.status === 'PREPARING').length,
      READY: ordersInRange.filter((o) => o.status === 'READY').length,
      SERVED: ordersInRange.filter((o) => o.status === 'SERVED').length,
      CANCELLED: cancelledOrdersCount,
    };

    const checklistSteps = [
      {
        key: 'branding',
        label: 'Configure restaurant profile & branding',
        completed: Boolean(restaurant?.logo || restaurant?.branding?.logoUrl),
      },
      {
        key: 'tables',
        label: 'Create dining tables & generate QR codes',
        completed: activeTablesCount > 0,
      },
      {
        key: 'categories',
        label: 'Create menu categories',
        completed: categoriesCount > 0,
      },
      {
        key: 'items',
        label: 'Add food items to your menu',
        completed: menuItemsCount > 0,
      },
      {
        key: 'staff',
        label: 'Invite & activate team members',
        completed: staffCount > 1,
      },
      {
        key: 'wifi',
        label: 'Configure guest Wi-Fi',
        completed: Boolean(wifiSettings?.isEnabled && wifiSettings?.networkName),
      },
    ];
    const completedChecklistCount = checklistSteps.filter((s) => s.completed).length;

    const result = {
      range: params.range,
      period: { start, end },
      currency: settings?.general?.currency === 'USD' || !settings?.general?.currency ? 'INR' : settings.general.currency,
      kpis: {
        collectedPaidRevenue,
        grossOrderValue,
        unpaidOrdersValue,
        totalOrders: nonCancelledOrders.length,
        cancelledOrders: cancelledOrdersCount,
        averageOrderValue:
          nonCancelledOrders.length > 0
            ? Number((grossOrderValue / nonCancelledOrders.length).toFixed(2))
            : 0,
        averagePrepMinutes: avgPrepMinutes,
        activeTablesCount,
        occupiedTablesCount,
        activeSessionsCount,
        pendingServiceRequestsCount,
        averageRating: reviewAgg[0]?.avgRating ? Number(reviewAgg[0].avgRating.toFixed(2)) : 0,
        totalReviews: reviewAgg[0]?.count ?? 0,
      },
      orderStatusBreakdown,
      dailySeries,
      topItems: topItemsAgg.map((t) => ({
        menuItemId: String(t._id),
        itemName: t.itemName,
        quantitySold: t.quantitySold,
        grossSales: Number(t.grossSales.toFixed(2)),
      })),
      recentOrders: ordersInRange.slice(0, 8).map((o) => ({
        id: o._id.toString(),
        orderNumber: o.orderNumber,
        tableNumber: o.tableNumberSnapshot,
        status: o.status,
        paymentStatus: o.paymentStatus,
        totalAmount: o.totalAmount,
        createdAt: o.createdAt,
      })),
      onboardingChecklist: {
        steps: checklistSteps,
        completedCount: completedChecklistCount,
        totalCount: checklistSteps.length,
        percentage: Math.round((completedChecklistCount / checklistSteps.length) * 100),
      },
    };

    return result;
  },

  async exportCsvReport(params: {
    restaurantId: string;
    range: AnalyticsRange;
    startDate?: string;
    endDate?: string;
  }): Promise<string> {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const { start, end } = resolveDateRange(params);

    const orders = await Order.find({
      restaurantId: restObjId,
      createdAt: { $gte: start, $lte: end },
    })
      .sort({ createdAt: -1 })
      .lean();

    const header = [
      'Order Number',
      'Date (UTC)',
      'Table',
      'Status',
      'Payment Status',
      'Subtotal',
      'Tax',
      'Service Charge',
      'Discount',
      'Total Amount',
      'Currency',
      'Customer Name',
    ];

    const rows = orders.map((o) => [
      o.orderNumber,
      new Date(o.createdAt).toISOString(),
      o.tableNumberSnapshot,
      o.status,
      o.paymentStatus,
      o.subtotal.toFixed(2),
      o.taxAmount.toFixed(2),
      o.serviceCharge.toFixed(2),
      o.discountAmount.toFixed(2),
      o.totalAmount.toFixed(2),
      o.currency,
      o.customerName ?? 'Guest',
    ]);

    return [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  },
};
