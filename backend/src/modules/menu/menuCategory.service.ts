import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { MenuCategory } from '../../models/menuCategory.model';
import { MenuItem } from '../../models/menuItem.model';
import { Restaurant } from '../../models/restaurant.model';
import { auditService } from '../../services/audit.service';
import { menuCacheService } from '../../services/menuCache.service';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId, sanitizeSearchRegex } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';
import { toMenuSlug } from './menu.helpers';
import { CreateCategoryInput, UpdateCategoryInput } from './menu.validation';

async function resolveRestaurantSlug(restaurantId: string): Promise<string | undefined> {
  const rest = await Restaurant.findById(restaurantId).select('slug').lean();
  return rest?.slug;
}

export const menuCategoryService = {
  async listCategories(params: {
    restaurantId: string;
    search?: string;
    isActive?: boolean;
    isPublished?: boolean;
    page?: number;
    limit?: number;
    sortBy?: 'displayOrder' | 'name' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjectId };

    if (params.isActive !== undefined) {
      filter.isActive = params.isActive;
    }
    if (params.isPublished !== undefined) {
      filter.isPublished = params.isPublished;
    }
    if (params.search && params.search.trim()) {
      const rx = new RegExp(sanitizeSearchRegex(params.search), 'i');
      filter.$or = [{ name: rx }, { description: rx }];
    }

    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(200, Math.max(1, params.limit ?? 100));
    const sortDir = params.sortOrder === 'desc' ? -1 : 1;
    const sortField = params.sortBy ?? 'displayOrder';

    const [categories, total, countRows] = await Promise.all([
      MenuCategory.find(filter)
        .sort({ [sortField]: sortDir, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MenuCategory.countDocuments(filter),
      MenuItem.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
        { $match: { restaurantId: restObjectId, isArchived: { $ne: true } } },
        { $group: { _id: '$categoryId', count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map<string, number>();
    for (const row of countRows) {
      countMap.set(row._id.toString(), row.count);
    }

    return {
      items: categories.map((cat) => ({
        id: cat._id.toString(),
        restaurantId: cat.restaurantId.toString(),
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        image: cat.image,
        icon: cat.icon,
        displayOrder: cat.displayOrder,
        isActive: cat.isActive,
        isPublished: cat.isPublished,
        itemCount: countMap.get(cat._id.toString()) ?? 0,
        createdAt: cat.createdAt,
        updatedAt: cat.updatedAt,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  },

  async getCategoryById(restaurantId: string, categoryId: string) {
    assertValidObjectId(categoryId, 'categoryId');
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const cat = await MenuCategory.findOne({
      _id: new mongoose.Types.ObjectId(categoryId),
      restaurantId: restObjectId,
    }).lean();

    if (!cat) {
      throw new AppError(
        'Menu category not found',
        HTTP_STATUS.NOT_FOUND,
        'MENU_CATEGORY_NOT_FOUND'
      );
    }

    const itemCount = await MenuItem.countDocuments({
      restaurantId: restObjectId,
      categoryId: cat._id,
      isArchived: { $ne: true },
    });

    return {
      id: cat._id.toString(),
      restaurantId: cat.restaurantId.toString(),
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      image: cat.image,
      icon: cat.icon,
      displayOrder: cat.displayOrder,
      isActive: cat.isActive,
      isPublished: cat.isPublished,
      itemCount,
      createdAt: cat.createdAt,
      updatedAt: cat.updatedAt,
    };
  },

  async createCategory(params: {
    restaurantId: string;
    actorUserId: string;
    input: CreateCategoryInput;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const slug = toMenuSlug(params.input.slug || params.input.name);

    const existing = await MenuCategory.findOne({ restaurantId: restObjectId, slug }).lean();
    if (existing) {
      throw new AppError(
        `A menu category with slug "${slug}" already exists for this restaurant`,
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_MENU_CATEGORY'
      );
    }

    const created = await MenuCategory.create({
      restaurantId: restObjectId,
      name: params.input.name,
      slug,
      description: params.input.description,
      image: params.input.image,
      icon: params.input.icon,
      displayOrder: params.input.displayOrder,
      isActive: params.input.isActive,
      isPublished: params.input.isPublished,
      createdBy: new mongoose.Types.ObjectId(params.actorUserId),
      updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.category_created',
      targetType: 'MenuCategory',
      targetId: created._id,
      metadata: { name: created.name, slug: created.slug },
    });

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    const responseData = {
      id: created._id.toString(),
      restaurantId: created.restaurantId.toString(),
      name: created.name,
      slug: created.slug,
      description: created.description,
      image: created.image,
      icon: created.icon,
      displayOrder: created.displayOrder,
      isActive: created.isActive,
      isPublished: created.isPublished,
      itemCount: 0,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };

    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_CATEGORY_CREATED, {
      category: responseData,
    });
    if (responseData.isActive && responseData.isPublished) {
      realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_CATEGORY_CREATED, {
        categoryId: responseData.id,
        name: responseData.name,
      });
    }

    return responseData;
  },

  async updateCategory(params: {
    restaurantId: string;
    categoryId: string;
    actorUserId: string;
    input: UpdateCategoryInput;
  }) {
    assertValidObjectId(params.categoryId, 'categoryId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const category = await MenuCategory.findOne({
      _id: new mongoose.Types.ObjectId(params.categoryId),
      restaurantId: restObjectId,
    });

    if (!category) {
      throw new AppError(
        'Menu category not found',
        HTTP_STATUS.NOT_FOUND,
        'MENU_CATEGORY_NOT_FOUND'
      );
    }

    const nextSlug =
      params.input.slug !== undefined
        ? toMenuSlug(params.input.slug)
        : params.input.name !== undefined && params.input.name !== category.name
          ? toMenuSlug(params.input.name)
          : category.slug;

    if (nextSlug !== category.slug) {
      const collision = await MenuCategory.findOne({
        restaurantId: restObjectId,
        slug: nextSlug,
        _id: { $ne: category._id },
      }).lean();
      if (collision) {
        throw new AppError(
          `Another category already uses slug "${nextSlug}"`,
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_MENU_CATEGORY'
        );
      }
      category.slug = nextSlug;
    }

    if (params.input.name !== undefined) category.name = params.input.name;
    if (params.input.description !== undefined) category.description = params.input.description;
    if (params.input.image !== undefined) category.image = params.input.image;
    if (params.input.icon !== undefined) category.icon = params.input.icon;
    if (params.input.displayOrder !== undefined) category.displayOrder = params.input.displayOrder;
    if (params.input.isActive !== undefined) category.isActive = params.input.isActive;
    if (params.input.isPublished !== undefined) category.isPublished = params.input.isPublished;
    category.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);

    await category.save();
    menuCacheService.invalidateRestaurant(params.restaurantId);

    const itemCount = await MenuItem.countDocuments({
      restaurantId: restObjectId,
      categoryId: category._id,
      isArchived: { $ne: true },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.category_updated',
      targetType: 'MenuCategory',
      targetId: category._id,
      metadata: { name: category.name, isActive: category.isActive, isPublished: category.isPublished },
    });

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    const updated = {
      id: category._id.toString(),
      restaurantId: category.restaurantId.toString(),
      name: category.name,
      slug: category.slug,
      description: category.description,
      image: category.image,
      icon: category.icon,
      displayOrder: category.displayOrder,
      isActive: category.isActive,
      isPublished: category.isPublished,
      itemCount,
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };

    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_CATEGORY_UPDATED, {
      category: updated,
    });
    realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_CATEGORY_UPDATED, {
      categoryId: updated.id,
      isActive: updated.isActive,
      isPublished: updated.isPublished,
    });

    return updated;
  },

  async reorderCategories(params: {
    restaurantId: string;
    actorUserId: string;
    orderedIds: string[];
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const objectIds = params.orderedIds.map((id) => new mongoose.Types.ObjectId(id));

    const foundCount = await MenuCategory.countDocuments({
      restaurantId: restObjectId,
      _id: { $in: objectIds },
    });

    if (foundCount !== new Set(params.orderedIds).size) {
      throw new AppError(
        'One or more category IDs do not belong to this restaurant',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_CATEGORY_ORDER'
      );
    }

    await MenuCategory.bulkWrite(
      objectIds.map((categoryId, index) => ({
        updateOne: {
          filter: { _id: categoryId, restaurantId: restObjectId },
          update: {
            $set: {
              displayOrder: index,
              updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
            },
          },
        },
      }))
    );

    menuCacheService.invalidateRestaurant(params.restaurantId);

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_CATEGORY_UPDATED, {
      reorderedIds: params.orderedIds,
    });
    realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_CATEGORY_UPDATED, {
      reordered: true,
    });

    return this.listCategories({ restaurantId: params.restaurantId });
  },

  async deleteCategory(params: {
    restaurantId: string;
    categoryId: string;
    actorUserId: string;
    reassignCategoryId?: string;
    archiveItems?: boolean;
  }) {
    assertValidObjectId(params.categoryId, 'categoryId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const categoryObjectId = new mongoose.Types.ObjectId(params.categoryId);

    if (params.reassignCategoryId) {
      assertValidObjectId(params.reassignCategoryId, 'reassignCategoryId');
      if (params.reassignCategoryId === params.categoryId) {
        throw new AppError(
          'Cannot reassign items to the same category being deleted',
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REASSIGNMENT_TARGET'
        );
      }
    }

    const result = await runInTransaction(async (session) => {
      const category = await MenuCategory.findOne({
        _id: categoryObjectId,
        restaurantId: restObjectId,
      }).session(session);

      if (!category) {
        throw new AppError(
          'Menu category not found',
          HTTP_STATUS.NOT_FOUND,
          'MENU_CATEGORY_NOT_FOUND'
        );
      }

      const itemCount = await MenuItem.countDocuments({
        restaurantId: restObjectId,
        categoryId: category._id,
        isArchived: { $ne: true },
      }).session(session);

      if (itemCount > 0) {
        if (params.reassignCategoryId) {
          const target = await MenuCategory.findOne({
            _id: new mongoose.Types.ObjectId(params.reassignCategoryId),
            restaurantId: restObjectId,
          }).session(session);

          if (!target) {
            throw new AppError(
              'Reassignment target category not found in this restaurant',
              HTTP_STATUS.NOT_FOUND,
              'REASSIGN_CATEGORY_NOT_FOUND'
            );
          }

          await MenuItem.updateMany(
            { restaurantId: restObjectId, categoryId: category._id },
            {
              $set: {
                categoryId: target._id,
                updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
              },
            },
            { session }
          );
        } else if (params.archiveItems) {
          await MenuItem.updateMany(
            { restaurantId: restObjectId, categoryId: category._id },
            {
              $set: {
                isArchived: true,
                isPublished: false,
                isAvailable: false,
                updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
              },
            },
            { session }
          );
        } else {
          throw new AppError(
            `Category "${category.name}" has ${itemCount} item(s). Reassign them to another category or choose archiveItems=true before deleting.`,
            HTTP_STATUS.CONFLICT,
            'CATEGORY_HAS_ITEMS'
          );
        }
      }

      await MenuCategory.deleteOne(
        { _id: category._id, restaurantId: restObjectId },
        { session }
      );

      return { deletedId: category._id.toString(), name: category.name, affectedItems: itemCount };
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.category_deleted',
      targetType: 'MenuCategory',
      targetId: result.deletedId,
      metadata: {
        name: result.name,
        reassignCategoryId: params.reassignCategoryId,
        archiveItems: Boolean(params.archiveItems),
        affectedItems: result.affectedItems,
      },
    });

    const slugStr = await resolveRestaurantSlug(params.restaurantId);
    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_CATEGORY_DELETED, {
      categoryId: result.deletedId,
    });
    realtimeService.emitToPublicMenu(slugStr, SOCKET_EVENTS.MENU_CATEGORY_DELETED, {
      categoryId: result.deletedId,
    });

    return result;
  },
};
