import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { Restaurant } from '../../models/restaurant.model';
import {
  IRestaurantSettings,
  RestaurantSettings,
} from '../../models/restaurantSettings.model';
import { auditService } from '../../services/audit.service';
import { mediaService } from '../../services/media.service';
import { AppError } from '../../utils/AppError';
import { RequestClientMeta } from '../auth/auth.service';
import {
  UpdateRestaurantFullProfileInput,
  UpdateRestaurantSettingsInput,
} from './restaurants.validation';

export const restaurantsService = {
  async getProfile(restaurantId: string) {
    const restaurant = await Restaurant.findById(new mongoose.Types.ObjectId(restaurantId));
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }
    return restaurant;
  },

  async updateProfile(
    restaurantId: string,
    actorUserId: string,
    input: UpdateRestaurantFullProfileInput,
    meta: RequestClientMeta
  ) {
    const restaurant = await Restaurant.findById(new mongoose.Types.ObjectId(restaurantId));
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    if (input.name !== undefined) restaurant.name = input.name;
    if (input.displayName !== undefined) restaurant.displayName = input.displayName;
    if (input.description !== undefined) restaurant.description = input.description;
    if (input.restaurantType !== undefined) restaurant.restaurantType = input.restaurantType;
    if (input.email !== undefined) restaurant.email = input.email.toLowerCase();
    if (input.phone !== undefined) restaurant.phone = input.phone;
    if (input.website !== undefined) restaurant.website = input.website;
    if (input.logo !== undefined) restaurant.logo = input.logo;
    if (input.coverImage !== undefined) restaurant.coverImage = input.coverImage;
    if (input.operatingTimezone !== undefined) {
      restaurant.operatingTimezone = input.operatingTimezone;
    }

    if (input.address) {
      restaurant.address = {
        ...restaurant.address,
        ...input.address,
      };
    }

    if (input.businessInfo) {
      restaurant.businessInfo = {
        ...(restaurant.businessInfo ?? {}),
        ...input.businessInfo,
      };
    }

    if (input.operatingHours) {
      restaurant.operatingHours = input.operatingHours;
    }

    if (input.branding) {
      restaurant.branding = {
        ...(restaurant.branding ?? { primaryColor: '#2563EB', secondaryColor: '#8B5CF6' }),
        ...input.branding,
      };
      if (input.branding.logoUrl) {
        restaurant.logo = input.branding.logoUrl;
      }
      if (input.branding.coverImageUrl) {
        restaurant.coverImage = input.branding.coverImageUrl;
      }
      if (input.branding.displayName) {
        restaurant.displayName = input.branding.displayName;
      }
    }

    await restaurant.save();

    await auditService.record({
      actorUserId,
      restaurantId: restaurant._id,
      action: 'restaurant.profile_updated',
      targetType: 'Restaurant',
      targetId: restaurant._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });

    return restaurant;
  },

  async uploadBrandingMedia(params: {
    restaurantId: string;
    actorUserId: string;
    assetType: 'logo' | 'cover';
    imageDataOrUrl: string;
    meta: RequestClientMeta;
  }) {
    const restaurant = await Restaurant.findById(
      new mongoose.Types.ObjectId(params.restaurantId)
    );
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const uploaded = await mediaService.uploadRestaurantAsset({
      restaurantId: params.restaurantId,
      assetType: params.assetType,
      imageDataOrUrl: params.imageDataOrUrl,
    });

    if (params.assetType === 'logo') {
      restaurant.logo = uploaded.url;
      restaurant.branding = {
        ...(restaurant.branding ?? { primaryColor: '#2563EB', secondaryColor: '#8B5CF6' }),
        logoUrl: uploaded.url,
      };
    } else {
      restaurant.coverImage = uploaded.url;
      restaurant.branding = {
        ...(restaurant.branding ?? { primaryColor: '#2563EB', secondaryColor: '#8B5CF6' }),
        coverImageUrl: uploaded.url,
      };
    }

    await restaurant.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurant._id,
      action: `restaurant.branding_${params.assetType}_updated`,
      targetType: 'Restaurant',
      targetId: restaurant._id,
      metadata: { storageMode: uploaded.storageMode, ipAddress: params.meta.ipAddress },
    });

    return {
      restaurant,
      upload: uploaded,
    };
  },

  async getOrCreateSettings(restaurantId: string): Promise<IRestaurantSettings> {
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);
    let settings = await RestaurantSettings.findOne({ restaurantId: restaurantObjectId });
    if (!settings) {
      const restaurant = await Restaurant.findById(restaurantObjectId);
      settings = await RestaurantSettings.create({
        restaurantId: restaurantObjectId,
        general: {
          displayName: restaurant?.displayName ?? restaurant?.name,
          timezone: restaurant?.operatingTimezone ?? 'Asia/Kolkata',
          currency: 'INR',
          language: 'en',
          defaultCountry: restaurant?.address?.country ?? 'India',
        },
      });
    } else if (settings.general?.currency === 'USD') {
      settings.general.currency = 'INR';
      await settings.save();
    }
    return settings;
  },

  async updateSettings(
    restaurantId: string,
    actorUserId: string,
    input: UpdateRestaurantSettingsInput,
    meta: RequestClientMeta
  ): Promise<IRestaurantSettings> {
    const settings = await this.getOrCreateSettings(restaurantId);

    if (input.general) {
      settings.general = { ...settings.general, ...input.general };
    }
    if (input.dining) {
      settings.dining = { ...settings.dining, ...input.dining };
    }
    if (input.qr) {
      settings.qr = { ...settings.qr, ...input.qr };
    }
    if (input.notifications) {
      settings.notifications = { ...settings.notifications, ...input.notifications };
    }
    if (input.billing) {
      settings.billing = { ...(settings.billing ?? {}), ...input.billing };
    }

    await settings.save();

    await auditService.record({
      actorUserId,
      restaurantId,
      action: 'restaurant.settings_updated',
      targetType: 'RestaurantSettings',
      targetId: settings._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });

    return settings;
  },
};
