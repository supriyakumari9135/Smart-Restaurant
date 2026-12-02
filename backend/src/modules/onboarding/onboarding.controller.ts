import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { formatSessionPayload, setAuthCookies } from '../auth/auth.controller';
import { onboardingService } from './onboarding.service';

export const getOnboardingStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const status = await onboardingService.getOnboardingStatus(req.auth!.user);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Onboarding status retrieved.',
      data: status,
    });
  }
);

export const createOnboardingRestaurant = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await onboardingService.createRestaurant(req.auth!.user, req.body, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });

    setAuthCookies(res, result.session.rawRefreshToken, result.session.refreshExpiresAt);

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Restaurant created and activated successfully.',
      data: {
        restaurant: result.restaurant,
        ...formatSessionPayload(result.session),
      },
    });
  }
);

export const updateOnboardingRestaurant = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurant = await onboardingService.updateRestaurant(
      req.tenant!.restaurantId,
      req.auth!.userId,
      req.body,
      {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      }
    );

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant profile updated successfully.',
      data: { restaurant },
    });
  }
);
