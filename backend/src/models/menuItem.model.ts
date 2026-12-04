import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const MENU_ITEM_TYPES = ['FOOD', 'BEVERAGE', 'DESSERT', 'COMBO', 'OTHER'] as const;
export type MenuItemType = (typeof MENU_ITEM_TYPES)[number];

export const DIETARY_TYPES = ['VEG', 'NON_VEG', 'EGG'] as const;
export type DietaryType = (typeof DIETARY_TYPES)[number];

export const ITEM_AVAILABILITY_STATUSES = [
  'AVAILABLE',
  'SOLD_OUT',
  'TEMPORARILY_UNAVAILABLE',
] as const;
export type ItemAvailabilityStatus = (typeof ITEM_AVAILABILITY_STATUSES)[number];

export interface IMenuItemImage {
  url: string;
  publicId?: string;
  storageMode: 'cloudinary' | 'placeholder';
  isPrimary: boolean;
  displayOrder: number;
}

export interface IMenuItemVariant {
  _id: mongoose.Types.ObjectId;
  name: string;
  size?: string;
  flavour?: string;
  portion?: string;
  description?: string;
  price: number;
  isAvailable: boolean;
  isDefault: boolean;
}

export interface IMenuItemAvailabilitySettings {
  status: ItemAvailabilityStatus;
  reason?: string;
  lastChangedBy?: mongoose.Types.ObjectId;
  lastChangedAt?: Date;
  scheduleEnabled?: boolean;
  availableFromTime?: string;
  availableToTime?: string;
}

export interface IMenuItem extends Document {
  _id: mongoose.Types.ObjectId;
  restaurantId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  subcategory?: string;
  name: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  images: IMenuItemImage[];
  primaryImage?: string;
  price: number;
  compareAtPrice?: number;
  itemType: MenuItemType;
  dietaryType: DietaryType;
  preparationTime: number;
  calories?: number;
  servingSize?: string;
  isBestseller: boolean;
  isFeatured: boolean;
  isAvailable: boolean;
  isPublished: boolean;
  isArchived: boolean;
  displayOrder: number;
  tags: string[];
  averageRating: number;
  ratingCount: number;
  variants: IMenuItemVariant[];
  variantRequired: boolean;
  addonGroupIds: mongoose.Types.ObjectId[];
  availabilitySettings: IMenuItemAvailabilitySettings;
  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const menuItemImageSchema = new Schema<IMenuItemImage>(
  {
    url: { type: String, required: true, trim: true, maxlength: 2000 },
    publicId: { type: String, trim: true, maxlength: 500 },
    storageMode: {
      type: String,
      enum: ['cloudinary', 'placeholder'],
      default: 'placeholder',
    },
    isPrimary: { type: Boolean, default: false },
    displayOrder: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const menuItemVariantSchema = new Schema<IMenuItemVariant>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    size: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    flavour: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    portion: {
      type: String,
      trim: true,
      maxlength: 40,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      max: 1000000,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const menuItemAvailabilitySchema = new Schema<IMenuItemAvailabilitySettings>(
  {
    status: {
      type: String,
      enum: ITEM_AVAILABILITY_STATUSES,
      default: 'AVAILABLE',
    },
    reason: { type: String, trim: true, maxlength: 240 },
    lastChangedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    lastChangedAt: { type: Date },
    scheduleEnabled: { type: Boolean, default: false },
    availableFromTime: { type: String, trim: true, maxlength: 10 },
    availableToTime: { type: String, trim: true, maxlength: 10 },
  },
  { _id: false }
);

const menuItemSchema = new Schema<IMenuItem>(
  {
    restaurantId: {
      type: Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'MenuCategory',
      required: true,
    },
    subcategory: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 140,
    },
    shortDescription: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    images: {
      type: [menuItemImageSchema],
      default: [],
    },
    primaryImage: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
      max: 1000000,
    },
    compareAtPrice: {
      type: Number,
      min: 0,
      max: 1000000,
    },
    itemType: {
      type: String,
      enum: MENU_ITEM_TYPES,
      default: 'FOOD',
    },
    dietaryType: {
      type: String,
      enum: DIETARY_TYPES,
      default: 'VEG',
    },
    preparationTime: {
      type: Number,
      required: true,
      default: 15,
      min: 0,
      max: 360,
    },
    calories: {
      type: Number,
      min: 0,
      max: 10000,
    },
    servingSize: {
      type: String,
      trim: true,
      maxlength: 60,
    },
    isBestseller: {
      type: Boolean,
      default: false,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isPublished: {
      type: Boolean,
      default: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    displayOrder: {
      type: Number,
      default: 0,
      min: 0,
      max: 10000,
    },
    tags: {
      type: [String],
      default: [],
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    variants: {
      type: [menuItemVariantSchema],
      default: [],
    },
    variantRequired: {
      type: Boolean,
      default: false,
    },
    addonGroupIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'AddonGroup',
      },
    ],
    availabilitySettings: {
      type: menuItemAvailabilitySchema,
      default: () => ({ status: 'AVAILABLE' }),
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.MENU_ITEMS,
  }
);

menuItemSchema.index({ restaurantId: 1, slug: 1 }, { unique: true });
menuItemSchema.index({ restaurantId: 1, categoryId: 1 });
menuItemSchema.index({ restaurantId: 1, isAvailable: 1 });
menuItemSchema.index({ restaurantId: 1, isPublished: 1 });
menuItemSchema.index({ restaurantId: 1, isBestseller: 1 });

export const MenuItem = mongoose.model<IMenuItem>('MenuItem', menuItemSchema);
