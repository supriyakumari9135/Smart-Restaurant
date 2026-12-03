import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { kitchenService } from './kitchen.service';

export const kitchenController = {
  getOrders: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.listActiveKitchenOrders(req.tenant!.restaurantId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Kitchen queue loaded.',
      data,
    });
  }),

  acceptOrder: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.acceptOrder({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      actorUserId: req.auth!.userId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Order accepted by kitchen.',
      data,
    });
  }),

  startOrder: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.startPreparation({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      actorUserId: req.auth!.userId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Order preparation started.',
      data,
    });
  }),

  readyOrder: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.markReady({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      actorUserId: req.auth!.userId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Order marked ready.',
      data,
    });
  }),

  markDelayed: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.markDelayed({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      actorUserId: req.auth!.userId,
      isDelayed: req.body.isDelayed,
      delayMinutes: req.body.delayMinutes,
      delayReason: req.body.delayReason,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: data.kitchen.isDelayed ? 'Order flagged as delayed.' : 'Delay flag cleared.',
      data,
    });
  }),

  setPriority: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.setPriority({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      actorUserId: req.auth!.userId,
      priority: req.body.priority,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Priority updated to ${data.kitchen.priority}.`,
      data,
    });
  }),

  updateNotes: asyncHandler(async (req: Request, res: Response) => {
    const data = await kitchenService.updateInternalNotes({
      restaurantId: req.tenant!.restaurantId,
      orderId: String(req.params.id),
      internalNotes: req.body.internalNotes,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Internal kitchen notes saved.',
      data,
    });
  }),
};
