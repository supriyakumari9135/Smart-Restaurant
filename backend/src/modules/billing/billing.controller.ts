import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { billingService } from './billing.service';

export const listBills = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    paymentStatus?: string;
    status?: 'OPEN' | 'PAID' | 'VOID';
    tableId?: string;
    page?: number;
    limit?: number;
  };

  const result = await billingService.listBills({
    restaurantId: req.tenant!.restaurantId,
    paymentStatus: query.paymentStatus,
    status: query.status,
    tableId: query.tableId,
    page: query.page ?? 1,
    limit: query.limit ?? 30,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Bills fetched successfully.',
    data: result.items,
    meta: result.meta,
  });
});

export const getBillById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const bill = await billingService.getBillById(req.tenant!.restaurantId, String(req.params.id));

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Bill details fetched successfully.',
    data: bill,
  });
});

export const generateBill = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const bill = await billingService.generateOrRefreshBillForSession({
    restaurantId: req.tenant!.restaurantId,
    tableSessionId: req.body.tableSessionId,
    actorUserId: req.auth!.userId,
    discountAmount: req.body.discountAmount,
    notes: req.body.notes,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Bill generated successfully.',
    data: bill,
  });
});

export const settleCashBill = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const bill = await billingService.settleBillByCash({
    restaurantId: req.tenant!.restaurantId,
    billId: String(req.params.id),
    actorUserId: req.auth!.userId,
    amount: req.body?.amount,
    discountAmount: req.body?.discountAmount,
    notes: req.body?.notes,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Bill settled via Cash.',
    data: bill,
  });
});
