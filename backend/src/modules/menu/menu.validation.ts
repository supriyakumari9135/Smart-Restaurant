import { z } from 'zod';
import { ADDON_SELECTION_TYPES } from '../../models/addonGroup.model';
import {
  DIETARY_TYPES,
  ITEM_AVAILABILITY_STATUSES,
  MENU_ITEM_TYPES,
} from '../../models/menuItem.model';
import { RESTAURANT_AVAILABILITY_STATUSES } from '../../models/menuSettings.model';

const objectIdString = z.string().trim().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

const menuItemImageSchema = z.object({
  url: z.string().trim().min(1).max(2000),
  publicId: z.string().trim().max(500).optional(),
  storageMode: z.enum(['cloudinary', 'placeholder']).default('placeholder'),
  isPrimary: z.boolean().default(false),
  displayOrder: z.number().int().min(0).max(100).default(0),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .min(2)
    .max(100)
    .optional(),
  description: z.string().trim().max(500).optional(),
  image: z.string().trim().max(2000).optional(),
  icon: z.string().trim().max(60).optional(),
  displayOrder: z.number().int().min(0).max(10000).default(0),
  isActive: z.boolean().default(true),
  isPublished: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const updateCategoryStatusSchema = z
  .object({
    isActive: z.boolean().optional(),
    isPublished: z.boolean().optional(),
  })
  .refine((val) => val.isActive !== undefined || val.isPublished !== undefined, {
    message: 'Provide at least isActive or isPublished',
  });

export const reorderCategoriesSchema = z.object({
  orderedIds: z.array(objectIdString).min(1, 'At least one category ID is required').max(200),
});

export const menuItemVariantSchema = z.object({
  id: objectIdString.optional(),
  name: z.string().trim().min(1, 'Variant name is required').max(80),
  size: z.string().trim().max(40).optional(),
  flavour: z.string().trim().max(40).optional(),
  portion: z.string().trim().max(40).optional(),
  description: z.string().trim().max(200).optional(),
  price: z.coerce.number().min(0, 'Variant price must be non-negative').max(1000000),
  isAvailable: z.boolean().default(true),
  isDefault: z.boolean().default(false),
});

const menuItemBaseSchema = z.object({
  categoryId: objectIdString,
  subcategory: z.string().trim().max(80).optional(),
  name: z.string().trim().min(2, 'Food name must be at least 2 characters').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens')
    .min(2)
    .max(140)
    .optional(),
  shortDescription: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  images: z.array(menuItemImageSchema).max(10).optional(),
  primaryImage: z.string().trim().max(2000).optional(),
  price: z.number().min(0, 'Price must be non-negative').max(1000000),
  compareAtPrice: z.number().min(0, 'Compare-at price must be non-negative').max(1000000).optional(),
  itemType: z.enum(MENU_ITEM_TYPES).default('FOOD'),
  dietaryType: z.enum(DIETARY_TYPES).default('VEG'),
  preparationTime: z.number().int().min(0, 'Preparation time cannot be negative').max(360).default(15),
  calories: z.number().int().min(0).max(10000).optional(),
  servingSize: z.string().trim().max(60).optional(),
  isBestseller: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  availabilityStatus: z.enum(ITEM_AVAILABILITY_STATUSES).optional(),
  availabilityReason: z.string().trim().max(240).optional(),
  isPublished: z.boolean().default(true),
  displayOrder: z.number().int().min(0).max(10000).default(0),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  variants: z.array(menuItemVariantSchema).max(30).optional(),
  variantRequired: z.boolean().optional(),
  addonGroupIds: z.array(objectIdString).max(20).optional(),
});

export const createMenuItemSchema = menuItemBaseSchema.superRefine((data, ctx) => {
  if (
    data.compareAtPrice !== undefined &&
    data.compareAtPrice > 0 &&
    data.compareAtPrice < data.price
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['compareAtPrice'],
      message: 'Compare-at price should be greater than or equal to the base price',
    });
  }
});

export const updateMenuItemSchema = menuItemBaseSchema.partial();

export const updateItemAvailabilitySchema = z.object({
  status: z.enum(ITEM_AVAILABILITY_STATUSES),
  reason: z.string().trim().max(240).optional(),
});

export const updateItemBooleanFlagSchema = z.object({
  value: z.boolean(),
});

export const createAddonGroupSchema = z
  .object({
    name: z.string().trim().min(2, 'Group name must be at least 2 characters').max(80),
    description: z.string().trim().max(300).optional(),
    selectionType: z.enum(ADDON_SELECTION_TYPES).default('SINGLE'),
    minSelections: z.number().int().min(0).max(50).default(0),
    maxSelections: z.number().int().min(1).max(50).default(1),
    isRequired: z.boolean().default(false),
    isActive: z.boolean().default(true),
    displayOrder: z.number().int().min(0).max(10000).default(0),
  })
  .superRefine((data, ctx) => {
    if (data.selectionType === 'SINGLE' && data.maxSelections !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxSelections'],
        message: 'SINGLE selection addon groups must have maxSelections equal to 1',
      });
    }

    if (data.minSelections > data.maxSelections) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minSelections'],
        message: 'minSelections cannot exceed maxSelections',
      });
    }

    if (data.isRequired && data.minSelections < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minSelections'],
        message: 'Required addon groups must require at least 1 selection',
      });
    }
  });

export const updateAddonGroupSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(300).optional(),
    selectionType: z.enum(ADDON_SELECTION_TYPES).optional(),
    minSelections: z.number().int().min(0).max(50).optional(),
    maxSelections: z.number().int().min(1).max(50).optional(),
    isRequired: z.boolean().optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((val) => Object.keys(val).length > 0, {
    message: 'Provide at least one field to update',
  });

export const createAddonOptionSchema = z.object({
  name: z.string().trim().min(1, 'Option name is required').max(80),
  description: z.string().trim().max(250).optional(),
  price: z.number().min(0, 'Option price must be non-negative').max(100000).default(0),
  isAvailable: z.boolean().default(true),
  displayOrder: z.number().int().min(0).max(10000).default(0),
});

export const updateAddonOptionSchema = createAddonOptionSchema.partial();

export const updateMenuSettingsSchema = z.object({
  restaurantStatus: z.enum(RESTAURANT_AVAILABILITY_STATUSES).optional(),
  ordersPaused: z.boolean().optional(),
  pauseReason: z.string().trim().max(240).optional(),
  busyMode: z.boolean().optional(),
  dineInEnabled: z.boolean().optional(),
  menuPublished: z.boolean().optional(),
  defaultPreparationTime: z.number().int().min(0).max(240).optional(),
  busyModePrepAdjustment: z.number().int().min(0).max(120).optional(),
  customPrepAdjustment: z.number().int().min(-30).max(120).optional(),
  respectOperatingHours: z.boolean().optional(),
  showSoldOutItemsInPublicMenu: z.boolean().optional(),
});

export const restaurantStatusToggleSchema = z.object({
  restaurantStatus: z.enum(RESTAURANT_AVAILABILITY_STATUSES),
  note: z.string().trim().max(240).optional(),
});

export const pauseOrdersToggleSchema = z.object({
  ordersPaused: z.boolean(),
  pauseReason: z.string().trim().max(240).optional(),
});

export const busyModeToggleSchema = z.object({
  busyMode: z.boolean(),
  busyModePrepAdjustment: z.number().int().min(0).max(120).optional(),
});

export const dineInToggleSchema = z.object({
  dineInEnabled: z.boolean(),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type CreateAddonGroupInput = z.infer<typeof createAddonGroupSchema>;
export type UpdateAddonGroupInput = z.infer<typeof updateAddonGroupSchema>;
export type CreateAddonOptionInput = z.infer<typeof createAddonOptionSchema>;
export type UpdateAddonOptionInput = z.infer<typeof updateAddonOptionSchema>;
export type UpdateMenuSettingsInput = z.infer<typeof updateMenuSettingsSchema>;
