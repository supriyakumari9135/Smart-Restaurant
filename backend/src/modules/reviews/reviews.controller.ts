import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { reviewsService } from './reviews.service';

export const listReviews = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    rating?: number;
    page?: number;
    limit?: number;
  };

  const result = await reviewsService.listReviews({
    restaurantId: req.tenant!.restaurantId,
    rating: query.rating,
    page: query.page ?? 1,
    limit: query.limit ?? 25,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Reviews fetched successfully.',
    data: result.items,
    summary: result.summary,
    meta: result.meta,
  });
});

export const respondToReview = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await reviewsService.respondToReview({
    restaurantId: req.tenant!.restaurantId,
    reviewId: String(req.params.id),
    actorUserId: req.auth!.userId,
    text: req.body.text,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Response saved successfully.',
    data: result,
  });
});
