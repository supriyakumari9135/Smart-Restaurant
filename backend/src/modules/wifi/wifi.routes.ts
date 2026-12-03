import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { validateRequest } from '../../middleware/validate';
import { getWifiSettings, upsertWifiSettings } from './wifi.controller';
import { upsertWifiSchema } from './wifi.validation';

const wifiRouter = Router();

wifiRouter.get(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.WIFI_MANAGE),
  getWifiSettings
);

wifiRouter.put(
  '/',
  authenticate,
  requireRestaurantMembership,
  requirePermission(PERMISSIONS.WIFI_MANAGE),
  validateRequest({ body: upsertWifiSchema }),
  upsertWifiSettings
);

export { wifiRouter };
