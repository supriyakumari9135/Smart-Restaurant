import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import {
  DIETARY_TYPES,
  DietaryType,
  ITEM_AVAILABILITY_STATUSES,
  ItemAvailabilityStatus,
  MENU_ITEM_TYPES,
  MenuItemType,
} from '../../models/menuItem.model';
import { mediaService } from '../../services/media.service';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import { addonService } from './addon.service';
import { menuAvailabilityService } from './menuAvailability.service';
import { menuCategoryService } from './menuCategory.service';
import { menuItemService } from './menuItem.service';
import { publicMenuService } from './publicMenu.service';

function requireTenantCtx(req: Request) {
  if (!req.tenant || !req.auth) {
    throw new AppError(
      'Authenticated restaurant tenant context is required',
      HTTP_STATUS.FORBIDDEN,
      'TENANT_CONTEXT_REQUIRED'
    );
  }
  return {
    restaurantId: req.tenant.restaurantId,
    restaurantObjectId: req.tenant.restaurant._id,
    actorUserId: req.auth.userId,
  };
}

function parseOptionalBool(value: unknown): boolean | undefined {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return undefined;
}

export const menuController = {
  // ===== Categories =====
  listCategories: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const sortByRaw = String(req.query.sortBy ?? '');
    const sortBy = ['displayOrder', 'name', 'createdAt'].includes(sortByRaw)
      ? (sortByRaw as 'displayOrder' | 'name' | 'createdAt')
      : undefined;

    const result = await menuCategoryService.listCategories({
      restaurantId,
      search: req.query.search ? String(req.query.search) : undefined,
      isActive: parseOptionalBool(req.query.isActive),
      isPublished: parseOptionalBool(req.query.isPublished),
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      sortBy,
      sortOrder: req.query.sortOrder === 'desc' ? 'desc' : 'asc',
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu categories fetched successfully.',
      data: result.items,
      meta: result.meta,
    });
  }),

  getCategoryById: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const data = await menuCategoryService.getCategoryById(restaurantId, String(req.params.id));
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu category loaded.',
      data,
    });
  }),

  createCategory: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuCategoryService.createCategory({
      restaurantId,
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Menu category created successfully.',
      data,
    });
  }),

  updateCategory: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuCategoryService.updateCategory({
      restaurantId,
      categoryId: String(req.params.id),
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu category updated successfully.',
      data,
    });
  }),

  updateCategoryStatus: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuCategoryService.updateCategory({
      restaurantId,
      categoryId: String(req.params.id),
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Category status updated.',
      data,
    });
  }),

  reorderCategories: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const result = await menuCategoryService.reorderCategories({
      restaurantId,
      actorUserId,
      orderedIds: req.body.orderedIds,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Categories reordered successfully.',
      data: result.items,
    });
  }),

  deleteCategory: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const reassignCategoryId = req.query.reassignCategoryId
      ? String(req.query.reassignCategoryId)
      : undefined;
    const archiveItems = req.query.archiveItems === 'true';

    const result = await menuCategoryService.deleteCategory({
      restaurantId,
      categoryId: String(req.params.id),
      actorUserId,
      reassignCategoryId,
      archiveItems,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu category deleted successfully.',
      data: result,
    });
  }),

  // ===== Food Items =====
  listItems: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const dietaryRaw = String(req.query.dietaryType ?? '');
    const dietaryType = (DIETARY_TYPES as readonly string[]).includes(dietaryRaw)
      ? (dietaryRaw as DietaryType)
      : undefined;

    const itemTypeRaw = String(req.query.itemType ?? '');
    const itemType = (MENU_ITEM_TYPES as readonly string[]).includes(itemTypeRaw)
      ? (itemTypeRaw as MenuItemType)
      : undefined;

    const availabilityRaw = String(req.query.availabilityStatus ?? '');
    const availabilityStatus = (ITEM_AVAILABILITY_STATUSES as readonly string[]).includes(
      availabilityRaw
    )
      ? (availabilityRaw as ItemAvailabilityStatus)
      : undefined;

    const sortRaw = String(req.query.sort ?? '');
    const sort = ['displayOrder', 'price_asc', 'price_desc', 'popularity', 'newest'].includes(
      sortRaw
    )
      ? (sortRaw as 'displayOrder' | 'price_asc' | 'price_desc' | 'popularity' | 'newest')
      : undefined;

    const result = await menuItemService.listItems({
      restaurantId,
      search: req.query.search ? String(req.query.search) : undefined,
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      dietaryType,
      itemType,
      availabilityStatus,
      isAvailable: parseOptionalBool(req.query.isAvailable),
      isPublished: parseOptionalBool(req.query.isPublished),
      isBestseller: parseOptionalBool(req.query.isBestseller),
      isFeatured: parseOptionalBool(req.query.isFeatured),
      sort,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food items loaded successfully.',
      data: {
        items: result.items,
        stats: result.stats,
      },
      meta: result.meta,
    });
  }),

  getItemById: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const data = await menuItemService.getItemById(restaurantId, String(req.params.id));
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food item loaded.',
      data,
    });
  }),

  createItem: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.createItem({
      restaurantId,
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Food item created successfully.',
      data,
    });
  }),

  updateItem: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.updateItem({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food item updated successfully.',
      data,
    });
  }),

  deleteItem: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.deleteItem({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food item deleted successfully.',
      data,
    });
  }),

  duplicateItem: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.duplicateItem({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
    });
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Food item duplicated as draft.',
      data,
    });
  }),

  updateItemAvailability: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.updateItemAvailability({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
      status: req.body.status,
      reason: req.body.reason,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food item availability updated.',
      data,
    });
  }),

  updateItemPublished: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.updateItemFlag({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
      field: 'isPublished',
      value: Boolean(req.body.value),
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Food item ${data.isPublished ? 'published' : 'unpublished'}.`,
      data,
    });
  }),

  updateItemFeatured: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.updateItemFlag({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
      field: 'isFeatured',
      value: Boolean(req.body.value),
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food item featured state updated.',
      data,
    });
  }),

  updateItemBestseller: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuItemService.updateItemFlag({
      restaurantId,
      itemId: String(req.params.id),
      actorUserId,
      field: 'isBestseller',
      value: Boolean(req.body.value),
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Food item bestseller state updated.',
      data,
    });
  }),

  // ===== Food Images =====
  getImageUploadSignature: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const folder = req.query.folder === 'categories' ? 'categories' : 'items';
    const data = mediaService.createSignedMenuUploadParams({ restaurantId, folder });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu image upload configuration retrieved.',
      data,
    });
  }),

  listImages: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const data = await mediaService.listMenuImages(restaurantId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu images fetched.',
      data,
    });
  }),

  uploadImage: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    if (!req.file) {
      throw new AppError(
        'Please attach an image file in the "image" field',
        HTTP_STATUS.BAD_REQUEST,
        'IMAGE_FILE_REQUIRED'
      );
    }

    const folder = req.body?.folder === 'categories' ? 'categories' : 'items';
    const data = await mediaService.uploadMenuImage({
      restaurantId,
      actorUserId,
      buffer: req.file.buffer,
      declaredMimeType: req.file.mimetype,
      originalName: req.file.originalname,
      folder,
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message:
        data.storageMode === 'cloudinary'
          ? 'Food image uploaded cleanly to Cloudinary.'
          : 'Cloudinary is unconfigured; placeholder image reference recorded for development.',
      data,
    });
  }),

  deleteImage: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    await mediaService.deleteMenuImage({
      restaurantId,
      actorUserId,
      imageId: String(req.params.imageId),
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu image deleted successfully.',
    });
  }),

  // ===== Addon Groups & Options =====
  listAddonGroups: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const data = await addonService.listAddonGroups(restaurantId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Addon groups loaded successfully.',
      data,
    });
  }),

  getAddonGroupById: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const data = await addonService.getAddonGroupById(restaurantId, String(req.params.id));
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Addon group loaded.',
      data,
    });
  }),

  createAddonGroup: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await addonService.createAddonGroup({
      restaurantId,
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Addon group created successfully.',
      data,
    });
  }),

  updateAddonGroup: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await addonService.updateAddonGroup({
      restaurantId,
      groupId: String(req.params.id),
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Addon group updated successfully.',
      data,
    });
  }),

  deleteAddonGroup: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await addonService.deleteAddonGroup({
      restaurantId,
      groupId: String(req.params.id),
      actorUserId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Addon group deleted successfully.',
      data,
    });
  }),

  createAddonOption: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await addonService.createAddonOption({
      restaurantId,
      groupId: String(req.params.groupId),
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Addon option created successfully.',
      data,
    });
  }),

  updateAddonOption: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await addonService.updateAddonOption({
      restaurantId,
      groupId: String(req.params.groupId),
      optionId: String(req.params.optionId),
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Addon option updated successfully.',
      data,
    });
  }),

  deleteAddonOption: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await addonService.deleteAddonOption({
      restaurantId,
      groupId: String(req.params.groupId),
      optionId: String(req.params.optionId),
      actorUserId,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Addon option deleted successfully.',
      data,
    });
  }),

  // ===== Menu Settings & Centralized Availability =====
  getMenuSettings: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId } = requireTenantCtx(req);
    const data = await menuAvailabilityService.getAuthoritativeState(restaurantId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant menu settings loaded.',
      data: data.availability,
    });
  }),

  updateMenuSettings: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuAvailabilityService.updateSettings({
      restaurantId,
      actorUserId,
      input: req.body,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Menu settings saved successfully.',
      data: data.availability,
    });
  }),

  toggleRestaurantStatus: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuAvailabilityService.setRestaurantStatus({
      restaurantId,
      actorUserId,
      restaurantStatus: req.body.restaurantStatus,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: `Restaurant status set to ${req.body.restaurantStatus}.`,
      data,
    });
  }),

  togglePauseOrders: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuAvailabilityService.setPauseOrders({
      restaurantId,
      actorUserId,
      ordersPaused: req.body.ordersPaused,
      pauseReason: req.body.pauseReason,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: req.body.ordersPaused ? 'Orders paused.' : 'Orders resumed.',
      data,
    });
  }),

  toggleBusyMode: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuAvailabilityService.setBusyMode({
      restaurantId,
      actorUserId,
      busyMode: req.body.busyMode,
      busyModePrepAdjustment: req.body.busyModePrepAdjustment,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: req.body.busyMode ? 'Busy mode activated.' : 'Busy mode disabled.',
      data,
    });
  }),

  toggleDineIn: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantId, actorUserId } = requireTenantCtx(req);
    const data = await menuAvailabilityService.setDineInEnabled({
      restaurantId,
      actorUserId,
      dineInEnabled: req.body.dineInEnabled,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: req.body.dineInEnabled ? 'Dine-in enabled.' : 'Dine-in disabled.',
      data,
    });
  }),

  // ===== Owner Customer-Facing Menu Preview =====
  getMenuPreview: asyncHandler(async (req: Request, res: Response) => {
    const { restaurantObjectId } = requireTenantCtx(req);
    const dietaryRaw = String(req.query.dietaryType ?? '');
    const dietaryType = (DIETARY_TYPES as readonly string[]).includes(dietaryRaw)
      ? (dietaryRaw as DietaryType)
      : undefined;

    const data = await publicMenuService.buildMenuForRestaurant(restaurantObjectId, {
      categoryId: req.query.categoryId ? String(req.query.categoryId) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      dietaryType,
      includeUnpublishedForOwner: req.query.includeUnpublished === 'true',
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 100,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Customer menu preview generated.',
      data,
    });
  }),
};
