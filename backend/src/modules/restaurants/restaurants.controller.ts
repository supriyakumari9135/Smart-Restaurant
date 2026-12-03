import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { entitlementService } from '../../services/entitlement.service';
import { asyncHandler } from '../../utils/asyncHandler';
import { restaurantsService } from './restaurants.service';

export const getRestaurantProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurant = await restaurantsService.getProfile(req.tenant!.restaurantId);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant profile loaded.',
      data: { restaurant },
    });
  }
);

export const updateRestaurantProfile = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurant = await restaurantsService.updateProfile(
      req.tenant!.restaurantId,
      req.auth!.userId,
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') }
    );

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant profile updated successfully.',
      data: { restaurant },
    });
  }
);

export const uploadBrandingMedia = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await restaurantsService.uploadBrandingMedia({
      restaurantId: req.tenant!.restaurantId,
      actorUserId: req.auth!.userId,
      assetType: req.body.assetType,
      imageDataOrUrl: req.body.imageDataOrUrl,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Branding asset updated successfully.',
      data: result,
    });
  }
);

export const getRestaurantSettings = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const settings = await restaurantsService.getOrCreateSettings(req.tenant!.restaurantId);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant settings loaded.',
      data: { settings },
    });
  }
);

export const updateRestaurantSettings = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const settings = await restaurantsService.updateSettings(
      req.tenant!.restaurantId,
      req.auth!.userId,
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') }
    );

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant settings saved successfully.',
      data: { settings },
    });
  }
);

export const getRestaurantEntitlements = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const entitlements = await entitlementService.getRestaurantEntitlements(req.tenant!.restaurantId);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant subscription entitlements loaded.',
      data: entitlements,
    });
  }
);
