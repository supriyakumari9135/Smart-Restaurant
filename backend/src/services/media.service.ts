import crypto from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { MenuImage } from '../models/menuImage.model';
import { auditService } from './audit.service';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { assertValidObjectId } from '../utils/sanitize';

export const ALLOWED_MENU_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type AllowedMenuImageMime = (typeof ALLOWED_MENU_IMAGE_MIMES)[number];

export const MAX_MENU_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const LOCAL_FOOD_FALLBACK_IMAGES = [
  '/images/food-pizza.jpg',
  '/images/food-burger.jpg',
  '/images/food-pasta.jpg',
  '/images/food-salad.jpg',
  '/images/food-drink.jpg',
  '/images/food-dessert.jpg',
] as const;

export interface MediaUploadResult {
  url: string;
  storageMode: 'cloudinary' | 'placeholder';
  publicId?: string;
}

export interface MenuImageUploadResult {
  id: string;
  url: string;
  publicId: string;
  storageMode: 'cloudinary' | 'placeholder';
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
}

if (env.CLOUDINARY.IS_CONFIGURED) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY.CLOUD_NAME,
    api_key: env.CLOUDINARY.API_KEY,
    api_secret: env.CLOUDINARY.API_SECRET,
    secure: true,
  });
}

/**
 * Inspects leading file bytes so spoofed extensions or Content-Type headers cannot bypass validation.
 */
export function detectImageMimeFromBuffer(buffer: Buffer): AllowedMenuImageMime | null {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" .... "WEBP"
  const riff = buffer.subarray(0, 4).toString('ascii');
  const webp = buffer.subarray(8, 12).toString('ascii');
  if (riff === 'RIFF' && webp === 'WEBP') {
    return 'image/webp';
  }

  return null;
}

function normalizeDeclaredMime(mime: string): string {
  const lowered = mime.toLowerCase().trim();
  return lowered === 'image/jpg' ? 'image/jpeg' : lowered;
}

function pickLocalFoodPlaceholder(seed: string): string {
  const digest = crypto.createHash('sha256').update(seed).digest();
  const idx = digest[0] % LOCAL_FOOD_FALLBACK_IMAGES.length;
  return LOCAL_FOOD_FALLBACK_IMAGES[idx];
}

function assertSafeAssetSource(trimmed: string): void {
  if (trimmed.startsWith('data:')) {
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(trimmed)) {
      throw new AppError(
        'Only base64 JPEG, PNG, and WebP data URIs are permitted (SVG/scripts blocked)',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_IMAGE_DATA_URI'
      );
    }
    return;
  }

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) {
      throw new AppError('Invalid relative asset path', HTTP_STATUS.BAD_REQUEST, 'INVALID_IMAGE_URL');
    }
    return;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError('Invalid asset URL format', HTTP_STATUS.BAD_REQUEST, 'INVALID_IMAGE_URL');
  }

  const host = parsed.hostname.toLowerCase();
  const isPrivateOrLoopback =
    host === 'localhost' ||
    host === '::1' ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);

  if (parsed.protocol !== 'https:' || isPrivateOrLoopback) {
    throw new AppError(
      'External asset URLs must use public HTTPS endpoints',
      HTTP_STATUS.BAD_REQUEST,
      'UNSAFE_IMAGE_URL'
    );
  }
}

export const mediaService = {
  async uploadRestaurantAsset(params: {
    restaurantId: string;
    assetType: 'logo' | 'cover';
    imageDataOrUrl: string;
  }): Promise<MediaUploadResult> {
    const trimmed = params.imageDataOrUrl.trim();
    if (!trimmed) {
      throw new AppError('Image payload is required', HTTP_STATUS.BAD_REQUEST, 'IMAGE_REQUIRED');
    }

    assertSafeAssetSource(trimmed);

    if (env.CLOUDINARY.IS_CONFIGURED && !env.IS_TEST) {
      const uploaded = await cloudinary.uploader.upload(trimmed, {
        folder: `smart-restaurant-os/${params.restaurantId}/${params.assetType}`,
        resource_type: 'image',
      });
      return {
        url: uploaded.secure_url,
        storageMode: 'cloudinary',
        publicId: uploaded.public_id,
      };
    }

    if (env.IS_PRODUCTION && trimmed.startsWith('data:')) {
      throw new AppError(
        'Cloudinary must be configured for direct image uploads in production',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'MEDIA_STORAGE_UNCONFIGURED'
      );
    }

    logger.info('Cloudinary not configured; using local development asset URL/placeholder', {
      restaurantId: params.restaurantId,
      assetType: params.assetType,
    });

    const fallbackPlaceholder =
      params.assetType === 'logo'
        ? '/icons/brand-mark.svg'
        : '/illustrations/platform-hero.svg';

    return {
      url:
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('/') ||
        trimmed.startsWith('data:image/')
          ? trimmed
          : fallbackPlaceholder,
      storageMode: 'placeholder',
    };
  },

  /**
   * Generates server-signed Cloudinary upload parameters scoped strictly to one restaurant folder.
   * Never exposes CLOUDINARY_API_SECRET to callers.
   */
  createSignedMenuUploadParams(params: { restaurantId: string; folder?: 'items' | 'categories' }) {
    if (!env.CLOUDINARY.IS_CONFIGURED || env.IS_TEST) {
      return {
        configured: false as const,
        fallbackEndpoint: '/api/v1/menu/images/upload',
        maxBytes: MAX_MENU_IMAGE_BYTES,
        allowedFormats: ['jpeg', 'png', 'webp'],
      };
    }

    const folder = `smart-restaurant-os/${params.restaurantId}/menu/${params.folder ?? 'items'}`;
    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign: Record<string, string | number> = {
      folder,
      timestamp,
      allowed_formats: 'jpg,jpeg,png,webp',
      format: 'webp',
    };

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      env.CLOUDINARY.API_SECRET ?? ''
    );

    return {
      configured: true as const,
      cloudName: env.CLOUDINARY.CLOUD_NAME,
      apiKey: env.CLOUDINARY.API_KEY,
      timestamp,
      signature,
      folder,
      allowedFormats: ['jpeg', 'png', 'webp'],
      maxBytes: MAX_MENU_IMAGE_BYTES,
    };
  },

  async uploadMenuImage(params: {
    restaurantId: string;
    actorUserId: string;
    buffer: Buffer;
    declaredMimeType: string;
    originalName?: string;
    folder?: 'items' | 'categories';
  }): Promise<MenuImageUploadResult> {
    if (!params.buffer || params.buffer.length === 0) {
      throw new AppError('Uploaded image file is empty', HTTP_STATUS.BAD_REQUEST, 'EMPTY_IMAGE');
    }

    if (params.buffer.length > MAX_MENU_IMAGE_BYTES) {
      throw new AppError(
        'Image size exceeds the 5 MB upload limit',
        HTTP_STATUS.BAD_REQUEST,
        'IMAGE_TOO_LARGE'
      );
    }

    const normalizedDeclared = normalizeDeclaredMime(params.declaredMimeType);
    if (!(ALLOWED_MENU_IMAGE_MIMES as readonly string[]).includes(normalizedDeclared)) {
      throw new AppError(
        'Unsupported image format. Only JPEG, PNG, and WebP images are allowed.',
        HTTP_STATUS.BAD_REQUEST,
        'UNSUPPORTED_IMAGE_TYPE'
      );
    }

    const detectedMime = detectImageMimeFromBuffer(params.buffer);
    if (!detectedMime || detectedMime !== normalizedDeclared) {
      throw new AppError(
        'Image binary signature does not match a valid JPEG, PNG, or WebP image.',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_IMAGE_CONTENT'
      );
    }

    const folderPath = `smart-restaurant-os/${params.restaurantId}/menu/${params.folder ?? 'items'}`;

    let url: string;
    let publicId: string;
    let storageMode: 'cloudinary' | 'placeholder';

    if (env.CLOUDINARY.IS_CONFIGURED && !env.IS_TEST) {
      const uploadResult = await new Promise<{ secure_url: string; public_id: string }>(
        (resolve, reject) => {
          const stream = cloudinary.uploader.upload_stream(
            {
              folder: folderPath,
              resource_type: 'image',
              format: 'webp',
              transformation: [{ width: 1400, height: 1400, crop: 'limit', quality: 'auto' }],
            },
            (error, result) => {
              if (error || !result) {
                reject(
                  error ??
                    new AppError(
                      'Failed to upload image to Cloudinary',
                      HTTP_STATUS.SERVICE_UNAVAILABLE,
                      'CLOUDINARY_UPLOAD_FAILED'
                    )
                );
                return;
              }
              resolve({ secure_url: result.secure_url, public_id: result.public_id });
            }
          );
          stream.end(params.buffer);
        }
      );

      url = uploadResult.secure_url;
      publicId = uploadResult.public_id;
      storageMode = 'cloudinary';
    } else {
      if (env.IS_PRODUCTION) {
        throw new AppError(
          'Cloudinary must be configured for food image uploads in production',
          HTTP_STATUS.SERVICE_UNAVAILABLE,
          'MEDIA_STORAGE_UNCONFIGURED'
        );
      }

      const uniqueToken = crypto.randomBytes(10).toString('hex');
      publicId = `placeholder/${params.restaurantId}/menu/${uniqueToken}`;
      url = pickLocalFoodPlaceholder(`${params.originalName ?? ''}:${uniqueToken}`);
      storageMode = 'placeholder';

      logger.info('Cloudinary not configured; stored placeholder reference for menu image', {
        restaurantId: params.restaurantId,
        storageMode,
      });
    }

    const imageDoc = await MenuImage.create({
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
      publicId,
      url,
      storageMode,
      mimeType: detectedMime,
      sizeBytes: params.buffer.length,
      originalName: params.originalName,
      uploadedBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.image_uploaded',
      targetType: 'MenuImage',
      targetId: imageDoc._id,
      metadata: {
        storageMode,
        mimeType: detectedMime,
        sizeBytes: params.buffer.length,
      },
    });

    return {
      id: imageDoc._id.toString(),
      url: imageDoc.url,
      publicId: imageDoc.publicId,
      storageMode: imageDoc.storageMode,
      mimeType: imageDoc.mimeType,
      sizeBytes: imageDoc.sizeBytes,
      originalName: imageDoc.originalName,
    };
  },

  async listMenuImages(restaurantId: string) {
    const records = await MenuImage.find({
      restaurantId: new mongoose.Types.ObjectId(restaurantId),
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return records.map((rec) => ({
      id: rec._id.toString(),
      url: rec.url,
      publicId: rec.publicId,
      storageMode: rec.storageMode,
      mimeType: rec.mimeType,
      sizeBytes: rec.sizeBytes,
      originalName: rec.originalName,
      createdAt: rec.createdAt,
    }));
  },

  async deleteMenuImage(params: {
    restaurantId: string;
    actorUserId: string;
    imageId: string;
  }): Promise<void> {
    assertValidObjectId(params.imageId, 'imageId');

    const imageDoc = await MenuImage.findOne({
      _id: new mongoose.Types.ObjectId(params.imageId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    });

    if (!imageDoc) {
      throw new AppError(
        'Menu image not found for this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'MENU_IMAGE_NOT_FOUND'
      );
    }

    if (imageDoc.storageMode === 'cloudinary' && env.CLOUDINARY.IS_CONFIGURED) {
      try {
        await cloudinary.uploader.destroy(imageDoc.publicId, { resource_type: 'image' });
      } catch (error) {
        logger.error('Failed to destroy Cloudinary menu image asset', {
          restaurantId: params.restaurantId,
          imageId: params.imageId,
          message: error instanceof Error ? error.message : String(error),
        });
        throw new AppError(
          'Failed to remove image from storage',
          HTTP_STATUS.SERVICE_UNAVAILABLE,
          'CLOUDINARY_DELETE_FAILED'
        );
      }
    }

    await MenuImage.deleteOne({
      _id: imageDoc._id,
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.image_removed',
      targetType: 'MenuImage',
      targetId: imageDoc._id,
      metadata: {
        storageMode: imageDoc.storageMode,
      },
    });
  },
};
