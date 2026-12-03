import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { AnalyticsRange, analyticsService } from './analytics.service';

export const getAnalyticsOverview = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      range?: AnalyticsRange;
      startDate?: string;
      endDate?: string;
    };

    const data = await analyticsService.getOverview({
      restaurantId: req.tenant!.restaurantId,
      range: query.range ?? '7d',
      startDate: query.startDate,
      endDate: query.endDate,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Analytics fetched successfully.',
      data,
    });
  }
);

export const getRevenueAnalytics = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      range?: AnalyticsRange;
      startDate?: string;
      endDate?: string;
    };

    const overview = await analyticsService.getOverview({
      restaurantId: req.tenant!.restaurantId,
      range: query.range ?? '7d',
      startDate: query.startDate,
      endDate: query.endDate,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Revenue analytics fetched successfully.',
      data: {
        range: overview.range,
        period: overview.period,
        currency: overview.currency,
        collectedPaidRevenue: overview.kpis.collectedPaidRevenue,
        grossOrderValue: overview.kpis.grossOrderValue,
        unpaidOrdersValue: overview.kpis.unpaidOrdersValue,
        averageOrderValue: overview.kpis.averageOrderValue,
        dailySeries: overview.dailySeries,
      },
    });
  }
);

export const getOrdersAnalytics = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      range?: AnalyticsRange;
      startDate?: string;
      endDate?: string;
    };

    const overview = await analyticsService.getOverview({
      restaurantId: req.tenant!.restaurantId,
      range: query.range ?? '7d',
      startDate: query.startDate,
      endDate: query.endDate,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Order analytics fetched successfully.',
      data: {
        range: overview.range,
        totalOrders: overview.kpis.totalOrders,
        cancelledOrders: overview.kpis.cancelledOrders,
        averagePrepMinutes: overview.kpis.averagePrepMinutes,
        orderStatusBreakdown: overview.orderStatusBreakdown,
        dailySeries: overview.dailySeries,
      },
    });
  }
);

export const getTopItemsAnalytics = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      range?: AnalyticsRange;
      startDate?: string;
      endDate?: string;
    };

    const overview = await analyticsService.getOverview({
      restaurantId: req.tenant!.restaurantId,
      range: query.range ?? '7d',
      startDate: query.startDate,
      endDate: query.endDate,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Top selling items fetched successfully.',
      data: overview.topItems,
    });
  }
);

export const exportAnalyticsCsv = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      range?: AnalyticsRange;
      startDate?: string;
      endDate?: string;
    };

    const csv = await analyticsService.exportCsvReport({
      restaurantId: req.tenant!.restaurantId,
      range: query.range ?? '30d',
      startDate: query.startDate,
      endDate: query.endDate,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="smart-restaurant-report.csv"');
    res.status(HTTP_STATUS.OK).send(csv);
  }
);
