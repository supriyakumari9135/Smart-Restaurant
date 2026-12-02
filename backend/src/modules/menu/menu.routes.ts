import { Router } from 'express';
import { PERMISSIONS } from '../../constants/permissions';
import {
  authenticate,
  requirePermission,
  requireRestaurantMembership,
} from '../../middleware/auth.middleware';
import { uploadSingleMenuImage } from '../../middleware/upload.middleware';
import { validateRequest } from '../../middleware/validate';
import { menuController } from './menu.controller';
import {
  busyModeToggleSchema,
  createAddonGroupSchema,
  createAddonOptionSchema,
  createCategorySchema,
  createMenuItemSchema,
  dineInToggleSchema,
  pauseOrdersToggleSchema,
  reorderCategoriesSchema,
  restaurantStatusToggleSchema,
  updateAddonGroupSchema,
  updateAddonOptionSchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
  updateItemAvailabilitySchema,
  updateItemBooleanFlagSchema,
  updateMenuItemSchema,
  updateMenuSettingsSchema,
} from './menu.validation';

const menuRouter = Router();

menuRouter.use(authenticate, requireRestaurantMembership);

// ===== Categories =====
menuRouter.get(
  '/categories',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.listCategories
);
menuRouter.post(
  '/categories',
  requirePermission(PERMISSIONS.MENU_CATEGORIES_MANAGE),
  validateRequest({ body: createCategorySchema }),
  menuController.createCategory
);
menuRouter.patch(
  '/categories/reorder',
  requirePermission(PERMISSIONS.MENU_CATEGORIES_MANAGE),
  validateRequest({ body: reorderCategoriesSchema }),
  menuController.reorderCategories
);
menuRouter.get(
  '/categories/:id',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.getCategoryById
);
menuRouter.put(
  '/categories/:id',
  requirePermission(PERMISSIONS.MENU_CATEGORIES_MANAGE),
  validateRequest({ body: updateCategorySchema }),
  menuController.updateCategory
);
menuRouter.patch(
  '/categories/:id/status',
  requirePermission(PERMISSIONS.MENU_CATEGORIES_MANAGE),
  validateRequest({ body: updateCategoryStatusSchema }),
  menuController.updateCategoryStatus
);
menuRouter.delete(
  '/categories/:id',
  requirePermission(PERMISSIONS.MENU_CATEGORIES_MANAGE),
  menuController.deleteCategory
);

// ===== Food Items =====
menuRouter.get(
  '/items',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.listItems
);
menuRouter.post(
  '/items',
  requirePermission(PERMISSIONS.MENU_CREATE),
  validateRequest({ body: createMenuItemSchema }),
  menuController.createItem
);
menuRouter.get(
  '/items/:id',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.getItemById
);
menuRouter.put(
  '/items/:id',
  requirePermission(PERMISSIONS.MENU_UPDATE),
  validateRequest({ body: updateMenuItemSchema }),
  menuController.updateItem
);
menuRouter.delete(
  '/items/:id',
  requirePermission(PERMISSIONS.MENU_DELETE),
  menuController.deleteItem
);
menuRouter.post(
  '/items/:id/duplicate',
  requirePermission(PERMISSIONS.MENU_CREATE),
  menuController.duplicateItem
);
menuRouter.patch(
  '/items/:id/availability',
  requirePermission(PERMISSIONS.MENU_AVAILABILITY_UPDATE),
  validateRequest({ body: updateItemAvailabilitySchema }),
  menuController.updateItemAvailability
);
menuRouter.patch(
  '/items/:id/publish',
  requirePermission(PERMISSIONS.MENU_PUBLISH),
  validateRequest({ body: updateItemBooleanFlagSchema }),
  menuController.updateItemPublished
);
menuRouter.patch(
  '/items/:id/featured',
  requirePermission(PERMISSIONS.MENU_UPDATE),
  validateRequest({ body: updateItemBooleanFlagSchema }),
  menuController.updateItemFeatured
);
menuRouter.patch(
  '/items/:id/bestseller',
  requirePermission(PERMISSIONS.MENU_UPDATE),
  validateRequest({ body: updateItemBooleanFlagSchema }),
  menuController.updateItemBestseller
);

// ===== Food Images =====
menuRouter.get(
  '/images/signature',
  requirePermission(PERMISSIONS.MENU_IMAGES_UPLOAD),
  menuController.getImageUploadSignature
);
menuRouter.get(
  '/images',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.listImages
);
menuRouter.post(
  '/images/upload',
  requirePermission(PERMISSIONS.MENU_IMAGES_UPLOAD),
  uploadSingleMenuImage,
  menuController.uploadImage
);
menuRouter.delete(
  '/images/:imageId',
  requirePermission(PERMISSIONS.MENU_IMAGES_UPLOAD),
  menuController.deleteImage
);

// ===== Addon Groups & Options =====
menuRouter.get(
  '/addon-groups',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.listAddonGroups
);
menuRouter.post(
  '/addon-groups',
  requirePermission(PERMISSIONS.MENU_ADDONS_MANAGE),
  validateRequest({ body: createAddonGroupSchema }),
  menuController.createAddonGroup
);
menuRouter.get(
  '/addon-groups/:id',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.getAddonGroupById
);
menuRouter.put(
  '/addon-groups/:id',
  requirePermission(PERMISSIONS.MENU_ADDONS_MANAGE),
  validateRequest({ body: updateAddonGroupSchema }),
  menuController.updateAddonGroup
);
menuRouter.delete(
  '/addon-groups/:id',
  requirePermission(PERMISSIONS.MENU_ADDONS_MANAGE),
  menuController.deleteAddonGroup
);
menuRouter.post(
  '/addon-groups/:groupId/options',
  requirePermission(PERMISSIONS.MENU_ADDONS_MANAGE),
  validateRequest({ body: createAddonOptionSchema }),
  menuController.createAddonOption
);
menuRouter.put(
  '/addon-groups/:groupId/options/:optionId',
  requirePermission(PERMISSIONS.MENU_ADDONS_MANAGE),
  validateRequest({ body: updateAddonOptionSchema }),
  menuController.updateAddonOption
);
menuRouter.delete(
  '/addon-groups/:groupId/options/:optionId',
  requirePermission(PERMISSIONS.MENU_ADDONS_MANAGE),
  menuController.deleteAddonOption
);

// ===== Menu Settings & Availability Controls =====
menuRouter.get(
  '/settings',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.getMenuSettings
);
menuRouter.put(
  '/settings',
  requirePermission(PERMISSIONS.MENU_SETTINGS_MANAGE),
  validateRequest({ body: updateMenuSettingsSchema }),
  menuController.updateMenuSettings
);
menuRouter.patch(
  '/settings/restaurant-status',
  requirePermission(PERMISSIONS.MENU_SETTINGS_MANAGE),
  validateRequest({ body: restaurantStatusToggleSchema }),
  menuController.toggleRestaurantStatus
);
menuRouter.patch(
  '/settings/pause-orders',
  requirePermission(PERMISSIONS.MENU_SETTINGS_MANAGE),
  validateRequest({ body: pauseOrdersToggleSchema }),
  menuController.togglePauseOrders
);
menuRouter.patch(
  '/settings/busy-mode',
  requirePermission(PERMISSIONS.MENU_SETTINGS_MANAGE),
  validateRequest({ body: busyModeToggleSchema }),
  menuController.toggleBusyMode
);
menuRouter.patch(
  '/settings/dine-in',
  requirePermission(PERMISSIONS.MENU_SETTINGS_MANAGE),
  validateRequest({ body: dineInToggleSchema }),
  menuController.toggleDineIn
);

// ===== Customer Menu Preview =====
menuRouter.get(
  '/preview',
  requirePermission(PERMISSIONS.MENU_READ),
  menuController.getMenuPreview
);

export { menuRouter };
