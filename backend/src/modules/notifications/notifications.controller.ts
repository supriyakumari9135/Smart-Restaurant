import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { notificationsService } from './notifications.service';

export const notificationsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const unreadOnly = req.query.unreadOnly === 'true';
    const data = await notificationsService.list(req.tenant!.restaurantId, unreadOnly);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Notifications fetched.',
      data,
    });
  }),

  markRead: asyncHandler(async (req: Request, res: Response) => {
    await notificationsService.markRead(req.tenant!.restaurantId, String(req.params.id));
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Notification marked as read.',
    });
  }),

  markAllRead: asyncHandler(async (req: Request, res: Response) => {
    await notificationsService.markAllRead(req.tenant!.restaurantId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'All notifications marked as read.',
    });
  }),
};
