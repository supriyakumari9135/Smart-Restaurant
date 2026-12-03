import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { ServiceRequestStatus, ServiceRequestType } from '../../models/serviceRequest.model';
import { asyncHandler } from '../../utils/asyncHandler';
import { serviceRequestsService } from './serviceRequests.service';

export const listServiceRequests = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      status?: ServiceRequestStatus;
      requestType?: ServiceRequestType;
      tableId?: string;
      page?: number;
      limit?: number;
    };

    const result = await serviceRequestsService.listRequests({
      restaurantId: req.tenant!.restaurantId,
      status: query.status,
      requestType: query.requestType,
      tableId: query.tableId,
      page: query.page ?? 1,
      limit: query.limit ?? 50,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Service requests fetched successfully.',
      data: result.items,
      stats: result.stats,
      meta: result.meta,
    });
  }
);

export const acceptServiceRequest = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await serviceRequestsService.acceptRequest({
      restaurantId: req.tenant!.restaurantId,
      requestId: String(req.params.id),
      actorUserId: req.auth!.userId,
      actorName: req.auth!.user.name,
      assignedToUserId: req.body?.assignedToUserId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Service request accepted.',
      data: result,
    });
  }
);

export const startServiceRequest = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await serviceRequestsService.startProgress({
      restaurantId: req.tenant!.restaurantId,
      requestId: String(req.params.id),
      actorUserId: req.auth!.userId,
      actorName: req.auth!.user.name,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Service request marked in progress.',
      data: result,
    });
  }
);

export const completeServiceRequest = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await serviceRequestsService.completeRequest({
      restaurantId: req.tenant!.restaurantId,
      requestId: String(req.params.id),
      actorUserId: req.auth!.userId,
      actorName: req.auth!.user.name,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Service request completed.',
      data: result,
    });
  }
);
