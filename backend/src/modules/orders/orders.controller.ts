import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { ORDER_STATUSES, OrderStatus } from '../../models/order.model';
import { asyncHandler } from '../../utils/asyncHandler';
import { ordersService } from './orders.service';

export const ordersController = {
  resolveQrForOrdering: asyncHandler(async (req: Request, res: Response) => {
    const slug = String(req.params.slug ?? '');
    const qrToken = String(req.params.qrToken ?? '');
    const data = await ordersService.resolvePublicQrForOrdering(slug, qrToken);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'QR dining session resolved.',
      data,
    });
  }),

  createPublicOrder: asyncHandler(async (req: Request, res: Response) => {
    const slug = String(req.params.slug ?? '');
    const result = await ordersService.createPublicOrder(slug, req.body);
    res.status(result.isIdempotentReplay ? HTTP_STATUS.OK : HTTP_STATUS.CREATED).json({
      success: true,
      message: result.isIdempotentReplay
        ? 'Existing order returned for idempotent retry.'
        : 'Order placed successfully.',
      data: result.order,
    });
  }),

  getPublicOrderByAccessToken: asyncHandler(async (req: Request, res: Response) => {
    const slug = String(req.params.slug ?? '');
    const orderAccessToken = String(req.params.orderAccessToken ?? '');
    const data = await ordersService.getPublicOrderByAccessToken(slug, orderAccessToken);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Order status retrieved.',
      data,
    });
  }),

  // ===== Authenticated Owner / Staff Order Management =====
  listOrders: asyncHandler(async (req: Request, res: Response) => {
    const restaurantId = req.tenant!.restaurantId;
    const statusRaw = String(req.query.status ?? '');
    const status = (ORDER_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as OrderStatus)
      : undefined;

    const result = await ordersService.listOrders({
      restaurantId,
      status,
      paymentStatus: req.query.paymentStatus ? String(req.query.paymentStatus) : undefined,
      tableId: req.query.tableId ? String(req.query.tableId) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 30,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Orders fetched successfully.',
      data: result.items,
      meta: result.meta,
    });
  }),

  getOrderById: asyncHandler(async (req: Request, res: Response) => {
    const data = await ordersService.getOrderById(
      req.tenant!.restaurantId,
      String(req.params.id)
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Order details fetched.',
      data,
    });
  }),

  updateOrderStatus: asyncHandler(async (req: Request, res: Response) => {
    const data = await ordersService.transitionOrderStatus({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      actorUserId: req.auth!.userId,
      status: req.body.status,
      note: req.body.note,
      cancelReason: req.body.cancelReason,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Order status updated to ${data.status}.`,
      data,
    });
  }),
};
