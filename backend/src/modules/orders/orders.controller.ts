import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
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
};
