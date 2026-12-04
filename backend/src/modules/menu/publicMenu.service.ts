import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AddonGroup } from '../../models/addonGroup.model';
import { AddonOption } from '../../models/addonOption.model';
import { MenuCategory } from '../../models/menuCategory.model';
import { DietaryType, MenuItem } from '../../models/menuItem.model';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantSettings } from '../../models/restaurantSettings.model';
import { menuCacheService } from '../../services/menuCache.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId, sanitizeSearchRegex } from '../../utils/sanitize';
import {
  evaluateAvailabilityState,
  menuAvailabilityService,
  toPublicAvailability,
} from './menuAvailability.service';

export interface PublicMenuQueryOptions {
  categoryId?: string;
  search?: string;
  dietaryType?: DietaryType;
  page?: number;
  limit?: number;
  includeUnpublishedForOwner?: boolean;
}

export const publicMenuService = {
  async buildMenuForRestaurant(
    restaurantId: mongoose.Types.ObjectId,
    options: PublicMenuQueryOptions = {}
  ) {
    const [restaurant, restaurantSettings, menuSettings] = await Promise.all([
      Restaurant.findById(restaurantId).lean(),
      RestaurantSettings.findOne({ restaurantId }).lean(),
      menuAvailabilityService.getOrCreateSettings(restaurantId.toString()),
    ]);

    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'Restaurant menu is currently unavailable',
        HTTP_STATUS.NOT_FOUND,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    const availability = evaluateAvailabilityState(restaurant, menuSettings);

    if (!options.includeUnpublishedForOwner && !menuSettings.menuPublished) {
      throw new AppError(
        'Menu is not published yet',
        HTTP_STATUS.NOT_FOUND,
        'MENU_NOT_PUBLISHED'
      );
    }

    const categoryFilter: Record<string, unknown> = { restaurantId };
    if (!options.includeUnpublishedForOwner) {
      categoryFilter.isActive = true;
      categoryFilter.isPublished = true;
    }

    const categories = await MenuCategory.find(categoryFilter)
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    const activeCategoryIds = categories.map((c) => c._id);

    const itemFilter: Record<string, unknown> = {
      restaurantId,
      isArchived: { $ne: true },
      categoryId: { $in: activeCategoryIds },
    };

    if (!options.includeUnpublishedForOwner) {
      itemFilter.isPublished = true;
      if (!menuSettings.showSoldOutItemsInPublicMenu) {
        itemFilter.isAvailable = true;
      }
    }

    if (options.categoryId) {
      assertValidObjectId(options.categoryId, 'categoryId');
      const reqCatId = new mongoose.Types.ObjectId(options.categoryId);
      const validCat = categories.some((c) => c._id.equals(reqCatId));
      if (!validCat) {
        itemFilter.categoryId = { $in: [] };
      } else {
        itemFilter.categoryId = reqCatId;
      }
    }

    if (options.dietaryType) {
      itemFilter.dietaryType = options.dietaryType;
    }

    if (options.search && options.search.trim()) {
      const rx = new RegExp(sanitizeSearchRegex(options.search), 'i');
      itemFilter.$or = [{ name: rx }, { shortDescription: rx }, { description: rx }, { tags: rx }];
    }

    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 50));

    const [items, total, addonGroups, addonOptions] = await Promise.all([
      MenuItem.find(itemFilter)
        .sort({ displayOrder: 1, isBestseller: -1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MenuItem.countDocuments(itemFilter),
      AddonGroup.find({ restaurantId, isActive: true })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
      AddonOption.find({ restaurantId })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
    ]);

    const optionsByGroup = new Map<string, typeof addonOptions>();
    for (const opt of addonOptions) {
      const gid = opt.addonGroupId.toString();
      const bucket = optionsByGroup.get(gid) ?? [];
      bucket.push(opt);
      optionsByGroup.set(gid, bucket);
    }

    const groupMap = new Map(addonGroups.map((g) => [g._id.toString(), g]));
    const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]));

    return {
      restaurant: {
        displayName:
          restaurantSettings?.general?.displayName ||
          restaurant.branding?.displayName ||
          restaurant.displayName ||
          restaurant.name,
        slug: restaurant.slug,
        logo: restaurant.logo ?? restaurant.branding?.logoUrl ?? null,
        coverImage: restaurant.coverImage ?? restaurant.branding?.coverImageUrl ?? null,
        restaurantType: restaurant.restaurantType,
        description: restaurant.description ?? null,
        currency:
          restaurantSettings?.general?.currency === 'USD' || !restaurantSettings?.general?.currency
            ? 'INR'
            : restaurantSettings.general.currency,
        branding: {
          primaryColor: restaurant.branding?.primaryColor ?? '#2563EB',
          secondaryColor: restaurant.branding?.secondaryColor ?? '#8B5CF6',
        },
      },
      availability: toPublicAvailability(availability),
      categories: categories.map((c) => ({
        id: c._id.toString(),
        name: c.name,
        slug: c.slug,
        description: c.description,
        image: c.image,
        icon: c.icon,
        displayOrder: c.displayOrder,
      })),
      items: items.map((item) => {
        const cat = categoryMap.get(item.categoryId.toString());
        return {
          id: item._id.toString(),
          categoryId: item.categoryId.toString(),
          categoryName: cat?.name ?? '',
          name: item.name,
          slug: item.slug,
          shortDescription: item.shortDescription,
          description: item.description,
          images: (item.images ?? []).map((img) => ({
            url: img.url,
            isPrimary: img.isPrimary,
            displayOrder: img.displayOrder,
          })),
          primaryImage: item.primaryImage ?? item.images?.[0]?.url ?? null,
          price: item.price,
          compareAtPrice: item.compareAtPrice,
          itemType: item.itemType,
          dietaryType: item.dietaryType,
          preparationTime:
            item.preparationTime +
            (menuSettings.busyMode ? menuSettings.busyModePrepAdjustment : 0),
          calories: item.calories,
          servingSize: item.servingSize,
          isBestseller: item.isBestseller,
          isFeatured: item.isFeatured,
          isAvailable: item.isAvailable,
          availabilityStatus: item.availabilitySettings?.status ?? 'AVAILABLE',
          tags: item.tags ?? [],
          averageRating: item.averageRating ?? 0,
          ratingCount: item.ratingCount ?? 0,
          subcategory: item.subcategory,
          variantRequired: Boolean(item.variantRequired),
          variants: (item.variants ?? []).map((v) => ({
            id: v._id.toString(),
            name: v.name,
            size: v.size,
            flavour: v.flavour,
            portion: v.portion,
            description: v.description,
            price: v.price,
            isAvailable: v.isAvailable,
            isDefault: v.isDefault,
          })),
          addonGroups: (item.addonGroupIds ?? [])
            .map((gid) => groupMap.get(gid.toString()))
            .filter(Boolean)
            .map((g) => ({
              id: g!._id.toString(),
              name: g!.name,
              description: g!.description,
              selectionType: g!.selectionType,
              minSelections: g!.minSelections,
              maxSelections: g!.maxSelections,
              isRequired: g!.isRequired,
              options: (optionsByGroup.get(g!._id.toString()) ?? []).map((opt) => ({
                id: opt._id.toString(),
                name: opt.name,
                description: opt.description,
                price: opt.price,
                isAvailable: opt.isAvailable,
              })),
            })),
        };
      }),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getPublicMenuBySlug(slug: string, options: PublicMenuQueryOptions) {
    const normalizedSlug = slug.trim().toLowerCase();
    const restaurant = await Restaurant.findOne({ slug: normalizedSlug, status: 'ACTIVE' })
      .select('_id')
      .lean();

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const cacheKey = `public_menu:${normalizedSlug}:${JSON.stringify(options)}`;
    const cached = menuCacheService.get<Awaited<ReturnType<typeof this.buildMenuForRestaurant>>>(
      cacheKey
    );
    if (cached) {
      return cached;
    }

    const payload = await this.buildMenuForRestaurant(restaurant._id, options);
    menuCacheService.set(restaurant._id.toString(), cacheKey, payload);
    return payload;
  },

  async getPublicCategoriesBySlug(slug: string) {
    const normalizedSlug = slug.trim().toLowerCase();
    const restaurant = await Restaurant.findOne({ slug: normalizedSlug, status: 'ACTIVE' })
      .select('_id')
      .lean();

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const menuSettings = await menuAvailabilityService.getOrCreateSettings(restaurant._id.toString());
    if (!menuSettings.menuPublished) {
      throw new AppError('Menu is not published yet', HTTP_STATUS.NOT_FOUND, 'MENU_NOT_PUBLISHED');
    }

    const categories = await MenuCategory.find({
      restaurantId: restaurant._id,
      isActive: true,
      isPublished: true,
    })
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    return categories.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      slug: c.slug,
      description: c.description,
      image: c.image,
      icon: c.icon,
      displayOrder: c.displayOrder,
    }));
  },

  async getPublicItemBySlug(slug: string, itemId: string) {
    assertValidObjectId(itemId, 'itemId');
    const normalizedSlug = slug.trim().toLowerCase();
    const restaurant = await Restaurant.findOne({ slug: normalizedSlug, status: 'ACTIVE' })
      .select('_id')
      .lean();

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const menuSettings = await menuAvailabilityService.getOrCreateSettings(restaurant._id.toString());
    if (!menuSettings.menuPublished) {
      throw new AppError('Menu is not published yet', HTTP_STATUS.NOT_FOUND, 'MENU_NOT_PUBLISHED');
    }

    const item = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      restaurantId: restaurant._id,
      isPublished: true,
      isArchived: { $ne: true },
    }).lean();

    if (!item) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    const category = await MenuCategory.findOne({
      _id: item.categoryId,
      restaurantId: restaurant._id,
      isActive: true,
      isPublished: true,
    }).lean();

    if (!category) {
      throw new AppError(
        'Menu item category is currently unavailable',
        HTTP_STATUS.NOT_FOUND,
        'MENU_CATEGORY_UNAVAILABLE'
      );
    }

    const [addonGroups, addonOptions] = await Promise.all([
      AddonGroup.find({
        _id: { $in: item.addonGroupIds ?? [] },
        restaurantId: restaurant._id,
        isActive: true,
      })
        .sort({ displayOrder: 1 })
        .lean(),
      AddonOption.find({
        addonGroupId: { $in: item.addonGroupIds ?? [] },
        restaurantId: restaurant._id,
      })
        .sort({ displayOrder: 1 })
        .lean(),
    ]);

    const optionsByGroup = new Map<string, typeof addonOptions>();
    for (const opt of addonOptions) {
      const gid = opt.addonGroupId.toString();
      const bucket = optionsByGroup.get(gid) ?? [];
      bucket.push(opt);
      optionsByGroup.set(gid, bucket);
    }

    return {
      id: item._id.toString(),
      categoryId: category._id.toString(),
      categoryName: category.name,
      name: item.name,
      slug: item.slug,
      shortDescription: item.shortDescription,
      description: item.description,
      images: (item.images ?? []).map((img) => ({
        url: img.url,
        isPrimary: img.isPrimary,
        displayOrder: img.displayOrder,
      })),
      primaryImage: item.primaryImage ?? item.images?.[0]?.url ?? null,
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      itemType: item.itemType,
      dietaryType: item.dietaryType,
      preparationTime:
        item.preparationTime + (menuSettings.busyMode ? menuSettings.busyModePrepAdjustment : 0),
      calories: item.calories,
      servingSize: item.servingSize,
      isBestseller: item.isBestseller,
      isFeatured: item.isFeatured,
      isAvailable: item.isAvailable,
      availabilityStatus: item.availabilitySettings?.status ?? 'AVAILABLE',
      tags: item.tags ?? [],
      averageRating: item.averageRating ?? 0,
      ratingCount: item.ratingCount ?? 0,
      subcategory: item.subcategory,
      variantRequired: Boolean(item.variantRequired),
      variants: (item.variants ?? []).map((v) => ({
        id: v._id.toString(),
        name: v.name,
        size: v.size,
        flavour: v.flavour,
        portion: v.portion,
        description: v.description,
        price: v.price,
        isAvailable: v.isAvailable,
        isDefault: v.isDefault,
      })),
      addonGroups: addonGroups.map((g) => ({
        id: g._id.toString(),
        name: g.name,
        description: g.description,
        selectionType: g.selectionType,
        minSelections: g.minSelections,
        maxSelections: g.maxSelections,
        isRequired: g.isRequired,
        options: (optionsByGroup.get(g._id.toString()) ?? []).map((opt) => ({
          id: opt._id.toString(),
          name: opt.name,
          description: opt.description,
          price: opt.price,
          isAvailable: opt.isAvailable,
        })),
      })),
    };
  },

  async getPublicAvailabilityBySlug(slug: string) {
    const normalizedSlug = slug.trim().toLowerCase();
    const restaurant = await Restaurant.findOne({ slug: normalizedSlug, status: 'ACTIVE' }).lean();

    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const menuSettings = await menuAvailabilityService.getOrCreateSettings(restaurant._id.toString());
    const availability = evaluateAvailabilityState(restaurant, menuSettings);
    return toPublicAvailability(availability);
  },
};
