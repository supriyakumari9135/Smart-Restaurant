import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { wifiService } from './wifi.service';

export const getWifiSettings = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await wifiService.getSettings(req.tenant!.restaurantId);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Wi-Fi settings fetched successfully.',
    data: result,
  });
});

export const upsertWifiSettings = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await wifiService.upsertSettings({
      restaurantId: req.tenant!.restaurantId,
      actorUserId: req.auth!.userId,
      networkName: req.body.networkName,
      password: req.body.password,
      instructions: req.body.instructions,
      isEnabled: req.body.isEnabled,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Wi-Fi settings updated successfully.',
      data: result,
    });
  }
);
