import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { DIETARY_TYPES, DietaryType } from '../../models/menuItem.model';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantSettings } from '../../models/restaurantSettings.model';
import { Table } from '../../models/table.model';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { hashToken, timingSafeEqualHex } from '../../utils/crypto';
import { publicMenuService } from '../menu/publicMenu.service';

export const resolvePublicQrToken = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const rawToken = String(req.params.token ?? '').trim();
    if (rawToken.length < 16) {
      throw new AppError('Invalid QR code', HTTP_STATUS.NOT_FOUND, 'QR_NOT_FOUND');
    }

    const incomingHash = hashToken(rawToken);
    const table = await Table.findOne({ qrToken: incomingHash });

    if (
      !table ||
      !timingSafeEqualHex(table.qrToken, incomingHash) ||
      !table.isActive ||
      table.status === 'INACTIVE'
    ) {
      throw new AppError(
        'This QR code is invalid or no longer active',
        HTTP_STATUS.NOT_FOUND,
        'QR_NOT_FOUND'
      );
    }

    const [restaurant, settings] = await Promise.all([
      Restaurant.findById(table.restaurantId),
      RestaurantSettings.findOne({ restaurantId: table.restaurantId }),
    ]);

    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'This restaurant is currently unavailable',
        HTTP_STATUS.NOT_FOUND,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    // Strict public allowlist: never expose owner, staff, private settings, subscription, or customer sessions
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'QR code resolved successfully.',
      data: {
        restaurant: {
          displayName:
            settings?.general?.displayName || restaurant.displayName || restaurant.name,
          slug: restaurant.slug,
          logo: restaurant.logo ?? restaurant.branding?.logoUrl ?? null,
          coverImage: restaurant.coverImage ?? restaurant.branding?.coverImageUrl ?? null,
          restaurantType: restaurant.restaurantType,
          description: restaurant.description ?? null,
          address: {
            street: restaurant.address.street,
            city: restaurant.address.city,
            state: restaurant.address.state,
            country: restaurant.address.country,
          },
          branding: {
            primaryColor: restaurant.branding?.primaryColor ?? '#2563EB',
            secondaryColor: restaurant.branding?.secondaryColor ?? '#8B5CF6',
          },
        },
        table: {
          tableNumber: table.tableNumber,
          displayName: table.displayName,
          capacity: table.capacity,
          floor: table.floor,
          qrVersion: table.qrVersion,
        },
        settings: {
          qrOrderingReady: settings?.dining?.qrOrderingReady ?? true,
          showRestaurantName: settings?.qr?.showRestaurantName ?? true,
          showTableNumber: settings?.qr?.showTableNumber ?? true,
        },
      },
    });
  }
);

export const getPublicRestaurantMenu = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const dietaryRaw = String(req.query.dietaryType ?? '');
    const dietaryType = (DIETARY_TYPES as readonly string[]).includes(dietaryRaw)
      ? (dietaryRaw as DietaryType)
      : undefined;

    const data = await publicMenuService.getPublicMenuBySlug(slug, {
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      dietaryType,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 50,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Public restaurant menu loaded.',
      data,
    });
  }
);

export const getPublicRestaurantCategories = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const data = await publicMenuService.getPublicCategoriesBySlug(slug);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Public menu categories loaded.',
      data,
    });
  }
);

export const getPublicRestaurantMenuItem = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const itemId = String(req.params.itemId ?? '').trim();
    const data = await publicMenuService.getPublicItemBySlug(slug, itemId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Public menu item loaded.',
      data,
    });
  }
);

export const getPublicRestaurantAvailability = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const slug = String(req.params.slug ?? '').trim().toLowerCase();
    const data = await publicMenuService.getPublicAvailabilityBySlug(slug);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Public restaurant availability loaded.',
      data,
    });
  }
);
