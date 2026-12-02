import mongoose, { Schema } from 'mongoose';
import { MENU_ITEM_TYPES, MenuItemType } from './menuItem.model';

export interface ISelectedAddonSnapshot {
  addonGroupId: mongoose.Types.ObjectId;
  groupName: string;
  optionId: mongoose.Types.ObjectId;
  optionName: string;
  optionPrice: number;
  optionPriceMinor: number;
}

export interface IOrderItemSnapshot {
  menuItemId: mongoose.Types.ObjectId;
  itemName: string;
  itemImage?: string;
  itemType: MenuItemType;
  basePrice: number;
  basePriceMinor: number;
  quantity: number;
  selectedAddons: ISelectedAddonSnapshot[];
  unitPrice: number;
  unitPriceMinor: number;
  lineTotal: number;
  lineTotalMinor: number;
  specialInstructions?: string;
}

export const selectedAddonSnapshotSchema = new Schema<ISelectedAddonSnapshot>(
  {
    addonGroupId: {
      type: Schema.Types.ObjectId,
      ref: 'AddonGroup',
      required: true,
    },
    groupName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    optionId: {
      type: Schema.Types.ObjectId,
      ref: 'AddonOption',
      required: true,
    },
    optionName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    optionPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    optionPriceMinor: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

export const orderItemSnapshotSchema = new Schema<IOrderItemSnapshot>(
  {
    menuItemId: {
      type: Schema.Types.ObjectId,
      ref: 'MenuItem',
      required: true,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    itemImage: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    itemType: {
      type: String,
      enum: MENU_ITEM_TYPES,
      default: 'FOOD',
      required: true,
    },
    basePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    basePriceMinor: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 50,
    },
    selectedAddons: {
      type: [selectedAddonSnapshotSchema],
      default: [],
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    unitPriceMinor: {
      type: Number,
      required: true,
      min: 0,
    },
    lineTotal: {
      type: Number,
      required: true,
      min: 0,
    },
    lineTotalMinor: {
      type: Number,
      required: true,
      min: 0,
    },
    specialInstructions: {
      type: String,
      trim: true,
      maxlength: 300,
    },
  },
  { _id: false }
);
