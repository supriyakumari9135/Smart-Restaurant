import crypto from 'crypto';
import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { AddonGroup } from '../../models/addonGroup.model';
import { AddonOption } from '../../models/addonOption.model';
import { MenuCategory } from '../../models/menuCategory.model';
import {
  DietaryType,
  IMenuItemImage,
  ItemAvailabilityStatus,
  MenuItem,
  MenuItemType,
} from '../../models/menuItem.model';
import { Restaurant } from '../../models/restaurant.model';
import { auditService } from '../../services/audit.service';
import { entitlementService } from '../../services/entitlement.service';
import { menuCacheService } from '../../services/menuCache.service';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId, sanitizeSearchRegex } from '../../utils/sanitize';
import { toMenuSlug } from './menu.helpers';
import { CreateMenuItemInput, UpdateMenuItemInput } from './menu.validation';

function serializeVariants(
  variants?: {
    _id: mongoose.Types.ObjectId;
    name: string;
    size?: string;
    flavour?: string;
    portion?: string;
    description?: string;
    price: number;
    isAvailable: boolean;
    isDefault: boolean;
  }[]
) {
  return (variants ?? []).map((v) => ({
    id: v._id.toString(),
    name: v.name,
    size: v.size,
    flavour: v.flavour,
    portion: v.portion,
    description: v.description,
    price: v.price,
    isAvailable: v.isAvailable,
    isDefault: v.isDefault,
  }));
}

function normalizeVariantsInput(
  variants?: CreateMenuItemInput['variants']
) {
  if (!variants || variants.length === 0) return [];
  let hasDefault = false;
  return variants.map((v) => {
    const isDefault = Boolean(v.isDefault) && !hasDefault;
    if (isDefault) hasDefault = true;
    return {
      _id: v.id ? new mongoose.Types.ObjectId(v.id) : new mongoose.Types.ObjectId(),
      name: v.name.trim(),
      size: v.size?.trim() || undefined,
      flavour: v.flavour?.trim() || undefined,
      portion: v.portion?.trim() || undefined,
      description: v.description?.trim() || undefined,
      price: Number(v.price),
      isAvailable: v.isAvailable ?? true,
      isDefault,
    };
  });
}

async function resolveRestaurantSlug(restaurantId: string): Promise<string | undefined> {
  const rest = await Restaurant.findById(restaurantId).select('slug').lean();
  return rest?.slug;
}

async function assertCategoryOwnership(restaurantId: string, categoryId: string) {
  assertValidObjectId(categoryId, 'categoryId');
  const category = await MenuCategory.findOne({
    _id: new mongoose.Types.ObjectId(categoryId),
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  }).lean();

  if (!category) {
    throw new AppError(
      'Menu category does not exist in this restaurant',
      HTTP_STATUS.BAD_REQUEST,
      'INVALID_MENU_CATEGORY'
    );
  }
  return category;
}

async function assertAddonGroupsOwnership(restaurantId: string, addonGroupIds?: string[]) {
  if (!addonGroupIds || addonGroupIds.length === 0) {
    return [];
  }

  const uniqueIds = [...new Set(addonGroupIds)];
  for (const id of uniqueIds) {
    assertValidObjectId(id, 'addonGroupId');
  }

  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
  const found = await AddonGroup.find({
    _id: { $in: objectIds },
    restaurantId: new mongoose.Types.ObjectId(restaurantId),
  })
    .select('_id')
    .lean();

  if (found.length !== uniqueIds.length) {
    throw new AppError(
      'One or more addon groups do not belong to this restaurant',
      HTTP_STATUS.BAD_REQUEST,
      'INVALID_ADDON_GROUP_REFERENCE'
    );
  }

  return objectIds;
}

function normalizeImages(
  images?: IMenuItemImage[],
  explicitPrimary?: string
): { images: IMenuItemImage[]; primaryImage?: string } {
  const normalized = (images ?? [])
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((img, idx) => ({
      ...img,
      displayOrder: idx,
    }));

  if (normalized.length === 0) {
    return {
      images: [],
      primaryImage: explicitPrimary,
    };
  }

  const hasPrimary = normalized.some((img) => img.isPrimary);
  const resolved = normalized.map((img, idx) => ({
    ...img,
    isPrimary: hasPrimary ? img.isPrimary : idx === 0,
  }));

  const primaryUrl =
    resolved.find((img) => img.isPrimary)?.url ?? explicitPrimary ?? resolved[0]?.url;

  return {
    images: resolved,
    primaryImage: primaryUrl,
  };
}

async function generateUniqueItemSlug(
  restaurantId: string,
  baseName: string,
  excludeId?: mongoose.Types.ObjectId
): Promise<string> {
  const baseSlug = toMenuSlug(baseName);
  const restObjectId = new mongoose.Types.ObjectId(restaurantId);

  const existing = await MenuItem.findOne({
    restaurantId: restObjectId,
    slug: baseSlug,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  }).lean();

  if (!existing) {
    return baseSlug;
  }

  const suffix = crypto.randomBytes(2).toString('hex');
  return `${baseSlug}-${suffix}`;
}

export const menuItemService = {
  async listItems(params: {
    restaurantId: string;
    search?: string;
    categoryId?: string;
    dietaryType?: DietaryType;
    itemType?: MenuItemType;
    availabilityStatus?: ItemAvailabilityStatus;
    isAvailable?: boolean;
    isPublished?: boolean;
    isBestseller?: boolean;
    isFeatured?: boolean;
    sort?: 'displayOrder' | 'price_asc' | 'price_desc' | 'popularity' | 'newest';
    page?: number;
    limit?: number;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = {
      restaurantId: restObjectId,
      isArchived: { $ne: true },
    };

    if (params.categoryId) {
      assertValidObjectId(params.categoryId, 'categoryId');
      filter.categoryId = new mongoose.Types.ObjectId(params.categoryId);
    }
    if (params.dietaryType) filter.dietaryType = params.dietaryType;
    if (params.itemType) filter.itemType = params.itemType;
    if (params.availabilityStatus) {
      filter['availabilitySettings.status'] = params.availabilityStatus;
    }
    if (params.isAvailable !== undefined) filter.isAvailable = params.isAvailable;
    if (params.isPublished !== undefined) filter.isPublished = params.isPublished;
    if (params.isBestseller !== undefined) filter.isBestseller = params.isBestseller;
    if (params.isFeatured !== undefined) filter.isFeatured = params.isFeatured;
    if (params.search && params.search.trim()) {
      const rx = new RegExp(sanitizeSearchRegex(params.search), 'i');
      filter.$or = [{ name: rx }, { shortDescription: rx }, { description: rx }, { tags: rx }];
    }

    let sortObj: Record<string, 1 | -1> = { displayOrder: 1, createdAt: -1 };
    if (params.sort === 'price_asc') sortObj = { price: 1, name: 1 };
    else if (params.sort === 'price_desc') sortObj = { price: -1, name: 1 };
    else if (params.sort === 'popularity') {
      sortObj = { isBestseller: -1, isFeatured: -1, displayOrder: 1 };
    } else if (params.sort === 'newest') sortObj = { createdAt: -1 };

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(200, Math.max(1, params.limit ?? 50));

    const [items, total, categories, addonGroups, summaryAgg] = await Promise.all([
      MenuItem.find(filter)
        .sort(sortObj)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MenuItem.countDocuments(filter),
      MenuCategory.find({ restaurantId: restObjectId }).select('_id name slug isActive').lean(),
      AddonGroup.find({ restaurantId: restObjectId }).select('_id name selectionType isRequired').lean(),
      MenuItem.aggregate<{
        _id: null;
        totalItems: number;
        publishedItems: number;
        availableItems: number;
        soldOutItems: number;
        bestsellers: number;
      }>([
        { $match: { restaurantId: restObjectId, isArchived: { $ne: true } } },
        {
          $group: {
            _id: null,
            totalItems: { $sum: 1 },
            publishedItems: { $sum: { $cond: ['$isPublished', 1, 0] } },
            availableItems: { $sum: { $cond: ['$isAvailable', 1, 0] } },
            soldOutItems: {
              $sum: {
                $cond: [{ $eq: ['$availabilitySettings.status', 'SOLD_OUT'] }, 1, 0],
              },
            },
            bestsellers: { $sum: { $cond: ['$isBestseller', 1, 0] } },
          },
        },
      ]),
    ]);

    const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]));
    const addonGroupMap = new Map(addonGroups.map((g) => [g._id.toString(), g]));

    const stats = summaryAgg[0] ?? {
      totalItems: 0,
      publishedItems: 0,
      availableItems: 0,
      soldOutItems: 0,
      bestsellers: 0,
    };

    return {
      items: items.map((item) => {
        const cat = categoryMap.get(item.categoryId.toString());
        return {
          id: item._id.toString(),
          restaurantId: item.restaurantId.toString(),
          categoryId: item.categoryId.toString(),
          category: cat
            ? { id: cat._id.toString(), name: cat.name, slug: cat.slug, isActive: cat.isActive }
            : null,
          name: item.name,
          slug: item.slug,
          shortDescription: item.shortDescription,
          description: item.description,
          images: item.images ?? [],
          primaryImage: item.primaryImage,
          price: item.price,
          compareAtPrice: item.compareAtPrice,
          itemType: item.itemType,
          dietaryType: item.dietaryType,
          preparationTime: item.preparationTime,
          calories: item.calories,
          servingSize: item.servingSize,
          isBestseller: item.isBestseller,
          isFeatured: item.isFeatured,
          isAvailable: item.isAvailable,
          isPublished: item.isPublished,
          displayOrder: item.displayOrder,
          tags: item.tags ?? [],
          subcategory: item.subcategory,
          variants: serializeVariants(item.variants),
          variantRequired: Boolean(item.variantRequired),
          addonGroupIds: (item.addonGroupIds ?? []).map((id) => id.toString()),
          addonGroups: (item.addonGroupIds ?? [])
            .map((id) => addonGroupMap.get(id.toString()))
            .filter(Boolean)
            .map((g) => ({
              id: g!._id.toString(),
              name: g!.name,
              selectionType: g!.selectionType,
              isRequired: g!.isRequired,
            })),
          availabilitySettings: {
            status: item.availabilitySettings?.status ?? 'AVAILABLE',
            reason: item.availabilitySettings?.reason,
            lastChangedBy: item.availabilitySettings?.lastChangedBy?.toString(),
            lastChangedAt: item.availabilitySettings?.lastChangedAt,
          },
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        };
      }),
      stats: {
        totalItems: stats.totalItems,
        publishedItems: stats.publishedItems,
        availableItems: stats.availableItems,
        soldOutItems: stats.soldOutItems,
        bestsellers: stats.bestsellers,
        totalCategories: categories.length,
      },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getItemById(restaurantId: string, itemId: string) {
    assertValidObjectId(itemId, 'itemId');
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const item = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(itemId),
      restaurantId: restObjectId,
      isArchived: { $ne: true },
    }).lean();

    if (!item) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    const [category, addonGroups, addonOptions] = await Promise.all([
      MenuCategory.findOne({ _id: item.categoryId, restaurantId: restObjectId }).lean(),
      AddonGroup.find({
        _id: { $in: item.addonGroupIds ?? [] },
        restaurantId: restObjectId,
      })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
      AddonOption.find({
        addonGroupId: { $in: item.addonGroupIds ?? [] },
        restaurantId: restObjectId,
      })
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

    return {
      id: item._id.toString(),
      restaurantId: item.restaurantId.toString(),
      categoryId: item.categoryId.toString(),
      category: category
        ? { id: category._id.toString(), name: category.name, slug: category.slug }
        : null,
      name: item.name,
      slug: item.slug,
      shortDescription: item.shortDescription,
      description: item.description,
      images: item.images ?? [],
      primaryImage: item.primaryImage,
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      itemType: item.itemType,
      dietaryType: item.dietaryType,
      preparationTime: item.preparationTime,
      calories: item.calories,
      servingSize: item.servingSize,
      isBestseller: item.isBestseller,
      isFeatured: item.isFeatured,
      isAvailable: item.isAvailable,
      isPublished: item.isPublished,
      displayOrder: item.displayOrder,
      tags: item.tags ?? [],
      subcategory: item.subcategory,
      variants: serializeVariants(item.variants),
      variantRequired: Boolean(item.variantRequired),
      addonGroupIds: (item.addonGroupIds ?? []).map((id) => id.toString()),
      addonGroups: addonGroups.map((g) => ({
        id: g._id.toString(),
        name: g.name,
        description: g.description,
        selectionType: g.selectionType,
        minSelections: g.minSelections,
        maxSelections: g.maxSelections,
        isRequired: g.isRequired,
        isActive: g.isActive,
        options: (optionsByGroup.get(g._id.toString()) ?? []).map((o) => ({
          id: o._id.toString(),
          name: o.name,
          description: o.description,
          price: o.price,
          isAvailable: o.isAvailable,
          displayOrder: o.displayOrder,
        })),
      })),
      availabilitySettings: {
        status: item.availabilitySettings?.status ?? 'AVAILABLE',
        reason: item.availabilitySettings?.reason,
        lastChangedBy: item.availabilitySettings?.lastChangedBy?.toString(),
        lastChangedAt: item.availabilitySettings?.lastChangedAt,
      },
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  },

  async createItem(params: {
    restaurantId: string;
    actorUserId: string;
    input: CreateMenuItemInput;
  }) {
    await entitlementService.assertResourceQuota(params.restaurantId, 'MENU_ITEMS');
    const [category, addonObjectIds] = await Promise.all([
      assertCategoryOwnership(params.restaurantId, params.input.categoryId),
      assertAddonGroupsOwnership(params.restaurantId, params.input.addonGroupIds),
    ]);

    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const requestedSlug = params.input.slug
      ? toMenuSlug(params.input.slug)
      : toMenuSlug(params.input.name);

    const existingSlug = await MenuItem.findOne({
      restaurantId: restObjectId,
      slug: requestedSlug,
    }).lean();

    if (existingSlug && params.input.slug) {
      throw new AppError(
        `A food item with slug "${requestedSlug}" already exists in this restaurant`,
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_MENU_ITEM_SLUG'
      );
    }

    const finalSlug = existingSlug
      ? await generateUniqueItemSlug(params.restaurantId, params.input.name)
      : requestedSlug;

    const { images, primaryImage } = normalizeImages(
      params.input.images,
      params.input.primaryImage
    );

    const availabilityStatus: ItemAvailabilityStatus =
      params.input.availabilityStatus ??
      (params.input.isAvailable ? 'AVAILABLE' : 'SOLD_OUT');
    const isAvailable = availabilityStatus === 'AVAILABLE' && params.input.isAvailable;

    const created = await MenuItem.create({
      restaurantId: restObjectId,
      categoryId: category._id,
      subcategory: params.input.subcategory?.trim() || undefined,
      name: params.input.name,
      slug: finalSlug,
      shortDescription: params.input.shortDescription,
      description: params.input.description,
      images,
      primaryImage,
      price: params.input.price,
      compareAtPrice: params.input.compareAtPrice,
      itemType: params.input.itemType,
      dietaryType: params.input.dietaryType,
      preparationTime: params.input.preparationTime,
      calories: params.input.calories,
      servingSize: params.input.servingSize,
      isBestseller: params.input.isBestseller,
      isFeatured: params.input.isFeatured,
      isAvailable,
      isPublished: params.input.isPublished,
      displayOrder: params.input.displayOrder,
      tags: params.input.tags ?? [],
      variants: normalizeVariantsInput(params.input.variants),
      variantRequired: Boolean(params.input.variantRequired),
      addonGroupIds: addonObjectIds,
      availabilitySettings: {
        status: availabilityStatus,
        reason: params.input.availabilityReason,
        lastChangedBy: new mongoose.Types.ObjectId(params.actorUserId),
        lastChangedAt: new Date(),
      },
      createdBy: new mongoose.Types.ObjectId(params.actorUserId),
      updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.item_created',
      targetType: 'MenuItem',
      targetId: created._id,
      metadata: {
        name: created.name,
        price: created.price,
        categoryId: created.categoryId.toString(),
      },
    });

    const item = await this.getItemById(params.restaurantId, created._id.toString());
    const slugStr = await resolveRestaurantSlug(params.restaurantId);

    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_ITEM_CREATED, {
      item,
    });
    if (item.isPublished) {
      realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_ITEM_CREATED, {
        itemId: item.id,
        categoryId: item.categoryId,
      });
    }

    return item;
  },

  async updateItem(params: {
    restaurantId: string;
    itemId: string;
    actorUserId: string;
    input: UpdateMenuItemInput;
  }) {
    assertValidObjectId(params.itemId, 'itemId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const item = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(params.itemId),
      restaurantId: restObjectId,
      isArchived: { $ne: true },
    });

    if (!item) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    const previousPrice = item.price;

    if (params.input.categoryId !== undefined) {
      const cat = await assertCategoryOwnership(params.restaurantId, params.input.categoryId);
      item.categoryId = cat._id;
    }

    if (params.input.addonGroupIds !== undefined) {
      item.addonGroupIds = await assertAddonGroupsOwnership(
        params.restaurantId,
        params.input.addonGroupIds
      );
    }

    if (params.input.slug !== undefined) {
      const nextSlug = toMenuSlug(params.input.slug);
      const collision = await MenuItem.findOne({
        restaurantId: restObjectId,
        slug: nextSlug,
        _id: { $ne: item._id },
      }).lean();
      if (collision) {
        throw new AppError(
          `Another menu item already uses slug "${nextSlug}"`,
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_MENU_ITEM_SLUG'
        );
      }
      item.slug = nextSlug;
    }

    if (params.input.name !== undefined) item.name = params.input.name;
    if (params.input.shortDescription !== undefined) item.shortDescription = params.input.shortDescription;
    if (params.input.description !== undefined) item.description = params.input.description;
    if (params.input.price !== undefined) item.price = params.input.price;
    if (params.input.compareAtPrice !== undefined) item.compareAtPrice = params.input.compareAtPrice;
    if (params.input.itemType !== undefined) item.itemType = params.input.itemType;
    if (params.input.dietaryType !== undefined) item.dietaryType = params.input.dietaryType;
    if (params.input.preparationTime !== undefined) item.preparationTime = params.input.preparationTime;
    if (params.input.calories !== undefined) item.calories = params.input.calories;
    if (params.input.servingSize !== undefined) item.servingSize = params.input.servingSize;
    if (params.input.isBestseller !== undefined) item.isBestseller = params.input.isBestseller;
    if (params.input.isFeatured !== undefined) item.isFeatured = params.input.isFeatured;
    if (params.input.isPublished !== undefined) item.isPublished = params.input.isPublished;
    if (params.input.displayOrder !== undefined) item.displayOrder = params.input.displayOrder;
    if (params.input.tags !== undefined) item.tags = params.input.tags;
    if (params.input.subcategory !== undefined) {
      item.subcategory = params.input.subcategory.trim() || undefined;
    }
    if (params.input.variants !== undefined) {
      item.variants = normalizeVariantsInput(params.input.variants);
    }
    if (params.input.variantRequired !== undefined) {
      item.variantRequired = params.input.variantRequired;
    }

    if (params.input.images !== undefined || params.input.primaryImage !== undefined) {
      const { images, primaryImage } = normalizeImages(
        params.input.images ?? item.images,
        params.input.primaryImage ?? item.primaryImage
      );
      item.images = images;
      item.primaryImage = primaryImage;
    }

    if (
      params.input.availabilityStatus !== undefined ||
      params.input.isAvailable !== undefined
    ) {
      const nextStatus: ItemAvailabilityStatus =
        params.input.availabilityStatus ??
        (params.input.isAvailable === false ? 'SOLD_OUT' : 'AVAILABLE');
      item.isAvailable = nextStatus === 'AVAILABLE';
      item.availabilitySettings = {
        ...item.availabilitySettings,
        status: nextStatus,
        reason: params.input.availabilityReason ?? item.availabilitySettings?.reason,
        lastChangedBy: new mongoose.Types.ObjectId(params.actorUserId),
        lastChangedAt: new Date(),
      };
    }

    if (
      item.compareAtPrice !== undefined &&
      item.compareAtPrice > 0 &&
      item.compareAtPrice < item.price
    ) {
      throw new AppError(
        'Compare-at price should be greater than or equal to the base price',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_COMPARE_PRICE'
      );
    }

    item.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await item.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: previousPrice !== item.price ? 'menu.item_price_changed' : 'menu.item_updated',
      targetType: 'MenuItem',
      targetId: item._id,
      metadata: {
        name: item.name,
        previousPrice,
        price: item.price,
      },
    });

    const updated = await this.getItemById(params.restaurantId, item._id.toString());
    const slugStr = await resolveRestaurantSlug(params.restaurantId);

    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_ITEM_UPDATED, {
      item: updated,
    });
    realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_ITEM_UPDATED, {
      itemId: updated.id,
      isPublished: updated.isPublished,
    });

    return updated;
  },

  async deleteItem(params: { restaurantId: string; itemId: string; actorUserId: string }) {
    assertValidObjectId(params.itemId, 'itemId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const deleted = await MenuItem.findOneAndDelete({
      _id: new mongoose.Types.ObjectId(params.itemId),
      restaurantId: restObjectId,
    });

    if (!deleted) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.item_deleted',
      targetType: 'MenuItem',
      targetId: deleted._id,
      metadata: { name: deleted.name },
    });

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_ITEM_DELETED, {
      itemId: deleted._id.toString(),
    });
    realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_ITEM_DELETED, {
      itemId: deleted._id.toString(),
    });

    return { deletedId: deleted._id.toString() };
  },

  async duplicateItem(params: { restaurantId: string; itemId: string; actorUserId: string }) {
    assertValidObjectId(params.itemId, 'itemId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const source = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(params.itemId),
      restaurantId: restObjectId,
      isArchived: { $ne: true },
    }).lean();

    if (!source) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    const copyName = `${source.name} (Copy)`;
    const slug = await generateUniqueItemSlug(params.restaurantId, copyName);

    const created = await MenuItem.create({
      restaurantId: restObjectId,
      categoryId: source.categoryId,
      name: copyName,
      slug,
      shortDescription: source.shortDescription,
      description: source.description,
      images: source.images ?? [],
      primaryImage: source.primaryImage,
      price: source.price,
      compareAtPrice: source.compareAtPrice,
      itemType: source.itemType,
      dietaryType: source.dietaryType,
      preparationTime: source.preparationTime,
      calories: source.calories,
      servingSize: source.servingSize,
      isBestseller: false,
      isFeatured: false,
      isAvailable: source.isAvailable,
      isPublished: false,
      displayOrder: source.displayOrder + 1,
      tags: source.tags ?? [],
      variants: (source.variants ?? []).map((v) => ({
        _id: new mongoose.Types.ObjectId(),
        name: v.name,
        size: v.size,
        flavour: v.flavour,
        portion: v.portion,
        description: v.description,
        price: v.price,
        isAvailable: v.isAvailable,
        isDefault: v.isDefault,
      })),
      variantRequired: Boolean(source.variantRequired),
      addonGroupIds: source.addonGroupIds ?? [],
      availabilitySettings: {
        status: source.availabilitySettings?.status ?? 'AVAILABLE',
        lastChangedBy: new mongoose.Types.ObjectId(params.actorUserId),
        lastChangedAt: new Date(),
      },
      createdBy: new mongoose.Types.ObjectId(params.actorUserId),
      updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.item_duplicated',
      targetType: 'MenuItem',
      targetId: created._id,
      metadata: { sourceItemId: source._id.toString(), name: created.name },
    });

    return this.getItemById(params.restaurantId, created._id.toString());
  },

  async updateItemAvailability(params: {
    restaurantId: string;
    itemId: string;
    actorUserId: string;
    status: ItemAvailabilityStatus;
    reason?: string;
  }) {
    assertValidObjectId(params.itemId, 'itemId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const item = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(params.itemId),
      restaurantId: restObjectId,
      isArchived: { $ne: true },
    });

    if (!item) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    const previousStatus = item.availabilitySettings?.status ?? 'AVAILABLE';
    item.isAvailable = params.status === 'AVAILABLE';
    item.availabilitySettings = {
      ...item.availabilitySettings,
      status: params.status,
      reason: params.status === 'AVAILABLE' ? undefined : params.reason,
      lastChangedBy: new mongoose.Types.ObjectId(params.actorUserId),
      lastChangedAt: new Date(),
    };
    item.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await item.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.item_availability_changed',
      targetType: 'MenuItem',
      targetId: item._id,
      metadata: {
        name: item.name,
        previousStatus,
        newStatus: params.status,
        reason: params.reason,
      },
    });

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    const updated = await this.getItemById(params.restaurantId, item._id.toString());

    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.MENU_ITEM_AVAILABILITY_CHANGED,
      {
        itemId: updated.id,
        isAvailable: updated.isAvailable,
        availabilityStatus: updated.availabilitySettings.status,
      }
    );
    if (updated.isPublished) {
      realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_ITEM_AVAILABILITY_CHANGED, {
        itemId: updated.id,
        isAvailable: updated.isAvailable,
        availabilityStatus: updated.availabilitySettings.status,
      });
    }

    return updated;
  },

  async updateItemFlag(params: {
    restaurantId: string;
    itemId: string;
    actorUserId: string;
    field: 'isPublished' | 'isFeatured' | 'isBestseller';
    value: boolean;
  }) {
    assertValidObjectId(params.itemId, 'itemId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const item = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(params.itemId),
      restaurantId: restObjectId,
      isArchived: { $ne: true },
    });

    if (!item) {
      throw new AppError('Menu item not found', HTTP_STATUS.NOT_FOUND, 'MENU_ITEM_NOT_FOUND');
    }

    item[params.field] = params.value;
    item.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await item.save();

    menuCacheService.invalidateRestaurant(params.restaurantId);

    const actionMap: Record<typeof params.field, string> = {
      isPublished: params.value ? 'menu.item_published' : 'menu.item_unpublished',
      isBestseller: 'menu.item_bestseller_updated',
      isFeatured: 'menu.item_featured_updated',
    };

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: actionMap[params.field],
      targetType: 'MenuItem',
      targetId: item._id,
      metadata: { name: item.name, [params.field]: params.value },
    });

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    const updated = await this.getItemById(params.restaurantId, item._id.toString());
    const eventName =
      params.field === 'isPublished'
        ? SOCKET_EVENTS.MENU_ITEM_PUBLISHED
        : SOCKET_EVENTS.MENU_ITEM_UPDATED;

    realtimeService.emitToRestaurant(params.restaurantId, eventName, { item: updated });
    realtimeService.emitToPublicMenu(slugStr, eventName, {
      itemId: updated.id,
      isPublished: updated.isPublished,
    });

    return updated;
  },
};
