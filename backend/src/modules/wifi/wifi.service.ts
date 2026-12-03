import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { Restaurant } from '../../models/restaurant.model';
import { WiFiSettings } from '../../models/wifiSettings.model';
import { auditService } from '../../services/audit.service';
import { AppError } from '../../utils/AppError';
import { decryptValue, encryptValue } from '../../utils/crypto';
import { resolvePublicQrTableAndSession } from '../../utils/publicQrContext';

export const wifiService = {
  async getSettings(restaurantId: string) {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const settings = await WiFiSettings.findOne({ restaurantId: restObjectId })
      .select('+passwordCiphertext')
      .exec();

    if (!settings) {
      return {
        networkName: '',
        password: '',
        hasPassword: false,
        instructions: '',
        isEnabled: false,
        updatedAt: null,
      };
    }

    let decryptedPassword = '';
    if (settings.passwordCiphertext) {
      try {
        decryptedPassword = decryptValue(settings.passwordCiphertext);
      } catch {
        decryptedPassword = '';
      }
    }

    return {
      networkName: settings.networkName,
      password: decryptedPassword,
      hasPassword: Boolean(decryptedPassword),
      instructions: settings.instructions ?? '',
      isEnabled: settings.isEnabled,
      updatedAt: settings.updatedAt,
    };
  },

  async upsertSettings(params: {
    restaurantId: string;
    actorUserId: string;
    networkName: string;
    password?: string;
    instructions?: string;
    isEnabled: boolean;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const updateData: Record<string, unknown> = {
      networkName: params.networkName.trim(),
      instructions: params.instructions?.trim() ?? '',
      isEnabled: params.isEnabled,
      updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
    };

    if (params.password !== undefined) {
      updateData.passwordCiphertext = params.password ? encryptValue(params.password) : '';
    }

    const updated = await WiFiSettings.findOneAndUpdate(
      { restaurantId: restObjectId },
      {
        $set: updateData,
        $setOnInsert: { restaurantId: restObjectId },
      },
      { upsert: true, new: true }
    )
      .select('+passwordCiphertext')
      .exec();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjectId,
      action: 'wifi.settings_updated',
      targetType: 'WiFiSettings',
      targetId: updated._id,
      metadata: {
        isEnabled: updated.isEnabled,
        networkName: updated.networkName,
      },
    });

    return this.getSettings(params.restaurantId);
  },

  async getPublicWifiByQr(params: { slug: string; qrToken: string }) {
    const { restaurant, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: false,
    });

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const settings = await WiFiSettings.findOne({ restaurantId: restaurant._id })
      .select('+passwordCiphertext')
      .exec();

    if (!settings || !settings.isEnabled || !settings.networkName) {
      return {
        isEnabled: false,
        networkName: null,
        password: null,
        instructions: null,
        requiresActiveSession: false,
      };
    }

    let password = '';
    if (settings.passwordCiphertext) {
      try {
        password = decryptValue(settings.passwordCiphertext);
      } catch {
        password = '';
      }
    }

    return {
      isEnabled: true,
      networkName: settings.networkName,
      password: session ? password : password || null,
      instructions: settings.instructions ?? null,
      hasActiveSession: Boolean(session),
    };
  },

  async getPublicWifiStatusBySlug(slug: string) {
    const restaurant = await Restaurant.findOne({ slug: slug.trim().toLowerCase(), status: 'ACTIVE' })
      .select('_id')
      .lean();
    if (!restaurant) return { isEnabled: false };
    const settings = await WiFiSettings.findOne({ restaurantId: restaurant._id })
      .select('isEnabled networkName')
      .lean();
    return {
      isEnabled: Boolean(settings?.isEnabled && settings?.networkName),
      networkName: settings?.isEnabled ? settings.networkName : null,
    };
  },
};
