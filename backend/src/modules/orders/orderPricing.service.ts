import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AddonGroup } from '../../models/addonGroup.model';
import { AddonOption } from '../../models/addonOption.model';
import { MenuCategory } from '../../models/menuCategory.model';
import { MenuItem } from '../../models/menuItem.model';
import {
  IOrderItemSnapshot,
  ISelectedAddonSnapshot,
  ISelectedVariantSnapshot,
} from '../../models/orderItem.model';
import { IRestaurantSettings } from '../../models/restaurantSettings.model';
import { AppError } from '../../utils/AppError';
import { OrderItemInput } from './order.validation';

export function toMinorUnits(amount: number): number {
  return Math.round(Number(amount) * 100);
}

export function fromMinorUnits(minor: number): number {
  return Number((minor / 100).toFixed(2));
}

export interface CalculatedOrderPricing {
  items: IOrderItemSnapshot[];
  subtotalMinor: number;
  subtotal: number;
  taxRatePercent: number;
  taxAmountMinor: number;
  taxAmount: number;
  serviceChargePercent: number;
  serviceChargeMinor: number;
  serviceCharge: number;
  discountAmountMinor: number;
  discountAmount: number;
  totalAmountMinor: number;
  totalAmount: number;
}

export const orderPricingService = {
  async calculateOrderPricing(params: {
    restaurantId: mongoose.Types.ObjectId;
    requestedItems: OrderItemInput[];
    restaurantSettings?: IRestaurantSettings | null;
    session?: mongoose.ClientSession | null;
  }): Promise<CalculatedOrderPricing> {
    if (params.requestedItems.length === 0) {
      throw new AppError('Cart cannot be empty', HTTP_STATUS.BAD_REQUEST, 'CART_EMPTY');
    }

    const totalUnits = params.requestedItems.reduce((sum, item) => sum + item.quantity, 0);
    if (totalUnits > 150) {
      throw new AppError(
        'Order quantity exceeds maximum allowed limit (150 items)',
        HTTP_STATUS.BAD_REQUEST,
        'ORDER_QUANTITY_LIMIT_EXCEEDED'
      );
    }

    const itemObjectIds = [
      ...new Set(params.requestedItems.map((i) => i.menuItemId)),
    ].map((id) => new mongoose.Types.ObjectId(id));

    const menuItemsQuery = MenuItem.find({
      _id: { $in: itemObjectIds },
      restaurantId: params.restaurantId,
      isArchived: { $ne: true },
    });
    if (params.session) menuItemsQuery.session(params.session);
    const menuItems = await menuItemsQuery.lean();

    const menuItemMap = new Map(menuItems.map((m) => [m._id.toString(), m]));

    // Ensure every referenced menu item belongs to this restaurant
    for (const reqItem of params.requestedItems) {
      if (!menuItemMap.has(reqItem.menuItemId)) {
        throw new AppError(
          'One or more menu items do not belong to this restaurant or no longer exist',
          HTTP_STATUS.BAD_REQUEST,
          'MENU_ITEM_UNAVAILABLE'
        );
      }
    }

    // Load categories & addon groups/options scoped strictly to this restaurant
    const categoryIds = [...new Set(menuItems.map((m) => m.categoryId.toString()))].map(
      (id) => new mongoose.Types.ObjectId(id)
    );
    const allAttachedGroupIds = [
      ...new Set(
        menuItems.flatMap((m) => (m.addonGroupIds ?? []).map((gid) => gid.toString()))
      ),
    ].map((id) => new mongoose.Types.ObjectId(id));

    const categoriesQuery = MenuCategory.find({
      _id: { $in: categoryIds },
      restaurantId: params.restaurantId,
    });
    const groupsQuery = AddonGroup.find({
      _id: { $in: allAttachedGroupIds },
      restaurantId: params.restaurantId,
    });
    const optionsQuery = AddonOption.find({
      addonGroupId: { $in: allAttachedGroupIds },
      restaurantId: params.restaurantId,
    });

    if (params.session) {
      categoriesQuery.session(params.session);
      groupsQuery.session(params.session);
      optionsQuery.session(params.session);
    }

    const [categories, addonGroups, addonOptions] = await Promise.all([
      categoriesQuery.lean(),
      groupsQuery.lean(),
      optionsQuery.lean(),
    ]);

    const categoryMap = new Map(categories.map((c) => [c._id.toString(), c]));
    const groupMap = new Map(addonGroups.map((g) => [g._id.toString(), g]));
    const optionMap = new Map(addonOptions.map((o) => [o._id.toString(), o]));

    const itemSnapshots: IOrderItemSnapshot[] = [];
    let subtotalMinor = 0;

    for (const reqItem of params.requestedItems) {
      const dbItem = menuItemMap.get(reqItem.menuItemId)!;

      if (!dbItem.isPublished) {
        throw new AppError(
          `"${dbItem.name}" is currently not published on the menu`,
          HTTP_STATUS.CONFLICT,
          'ITEM_NOT_PUBLISHED'
        );
      }

      const category = categoryMap.get(dbItem.categoryId.toString());
      if (!category || !category.isActive || !category.isPublished) {
        throw new AppError(
          `"${dbItem.name}" category is currently unavailable`,
          HTTP_STATUS.CONFLICT,
          'CATEGORY_UNAVAILABLE'
        );
      }

      if (!dbItem.isAvailable || dbItem.availabilitySettings?.status !== 'AVAILABLE') {
        throw new AppError(
          `"${dbItem.name}" is currently ${
            dbItem.availabilitySettings?.status === 'SOLD_OUT' ? 'sold out' : 'unavailable'
          }`,
          HTTP_STATUS.CONFLICT,
          'ITEM_SOLD_OUT'
        );
      }

      const itemAttachedGroupIds = (dbItem.addonGroupIds ?? []).map((id) => id.toString());
      const itemAttachedGroupSet = new Set(itemAttachedGroupIds);

      // Build map of customer-submitted selections per group
      const submittedByGroup = new Map<string, string[]>();
      for (const sel of reqItem.selectedAddons ?? []) {
        if (!itemAttachedGroupSet.has(sel.addonGroupId)) {
          throw new AppError(
            `Customization group does not belong to "${dbItem.name}"`,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_ADDON_SELECTION'
          );
        }
        const uniqueOptionIds = [...new Set(sel.optionIds)];
        if (uniqueOptionIds.length !== sel.optionIds.length) {
          throw new AppError(
            `Duplicate add-on option selected for "${dbItem.name}"`,
            HTTP_STATUS.BAD_REQUEST,
            'DUPLICATE_ADDON_OPTION'
          );
        }
        submittedByGroup.set(sel.addonGroupId, uniqueOptionIds);
      }

      const selectedAddonsSnapshot: ISelectedAddonSnapshot[] = [];
      let addonsUnitMinor = 0;

      // Validate EVERY active addon group attached to this item (catches missing required groups)
      for (const attachedGroupId of itemAttachedGroupIds) {
        const group = groupMap.get(attachedGroupId);
        if (!group || !group.isActive) {
          // Skip disabled groups unless customer explicitly submitted options for an inactive group
          if ((submittedByGroup.get(attachedGroupId)?.length ?? 0) > 0) {
            throw new AppError(
              `Add-on group for "${dbItem.name}" is no longer available`,
              HTTP_STATUS.CONFLICT,
              'ADDON_GROUP_UNAVAILABLE'
            );
          }
          continue;
        }

        const chosenOptionIds = submittedByGroup.get(attachedGroupId) ?? [];

        if (group.selectionType === 'SINGLE' && chosenOptionIds.length > 1) {
          throw new AppError(
            `Only 1 option may be selected for "${group.name}"`,
            HTTP_STATUS.BAD_REQUEST,
            'ADDON_SINGLE_SELECTION_EXCEEDED'
          );
        }

        const requiredMin = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections;
        if (chosenOptionIds.length < requiredMin) {
          throw new AppError(
            `Please select at least ${requiredMin} option(s) for "${group.name}"`,
            HTTP_STATUS.BAD_REQUEST,
            'REQUIRED_ADDON_MISSING'
          );
        }

        if (chosenOptionIds.length > group.maxSelections) {
          throw new AppError(
            `You can select at most ${group.maxSelections} option(s) for "${group.name}"`,
            HTTP_STATUS.BAD_REQUEST,
            'ADDON_MAX_SELECTION_EXCEEDED'
          );
        }

        for (const optId of chosenOptionIds) {
          const dbOpt = optionMap.get(optId);
          if (!dbOpt || dbOpt.addonGroupId.toString() !== group._id.toString()) {
            throw new AppError(
              `Selected add-on option does not belong to "${group.name}"`,
              HTTP_STATUS.BAD_REQUEST,
              'INVALID_ADDON_OPTION'
            );
          }

          if (!dbOpt.isAvailable) {
            throw new AppError(
              `Add-on "${dbOpt.name}" in "${group.name}" is currently unavailable`,
              HTTP_STATUS.CONFLICT,
              'ADDON_OPTION_UNAVAILABLE'
            );
          }

          const optionPriceMinor = toMinorUnits(dbOpt.price);
          addonsUnitMinor += optionPriceMinor;

          selectedAddonsSnapshot.push({
            addonGroupId: group._id,
            groupName: group.name,
            optionId: dbOpt._id,
            optionName: dbOpt.name,
            optionPrice: fromMinorUnits(optionPriceMinor),
            optionPriceMinor,
          });
        }
      }

      const dbVariants = dbItem.variants ?? [];
      let selectedVariantSnapshot: ISelectedVariantSnapshot | undefined;
      let basePriceMinor = toMinorUnits(dbItem.price);

      if (reqItem.variantId) {
        const matchedVariant = dbVariants.find((v) => v._id.toString() === reqItem.variantId);
        if (!matchedVariant) {
          throw new AppError(
            `Selected variant does not belong to "${dbItem.name}"`,
            HTTP_STATUS.BAD_REQUEST,
            'INVALID_VARIANT_SELECTION'
          );
        }
        if (!matchedVariant.isAvailable) {
          throw new AppError(
            `"${dbItem.name} (${matchedVariant.name})" is currently unavailable`,
            HTTP_STATUS.CONFLICT,
            'VARIANT_UNAVAILABLE'
          );
        }
        basePriceMinor = toMinorUnits(matchedVariant.price);
        selectedVariantSnapshot = {
          variantId: matchedVariant._id,
          name: matchedVariant.name,
          size: matchedVariant.size,
          flavour: matchedVariant.flavour,
          portion: matchedVariant.portion,
          price: fromMinorUnits(basePriceMinor),
          priceMinor: basePriceMinor,
        };
      } else if (dbItem.variantRequired && dbVariants.length > 0) {
        throw new AppError(
          `Please select a variant for "${dbItem.name}"`,
          HTTP_STATUS.BAD_REQUEST,
          'REQUIRED_VARIANT_MISSING'
        );
      }

      const unitPriceMinor = basePriceMinor + addonsUnitMinor;
      const lineTotalMinor = unitPriceMinor * reqItem.quantity;

      subtotalMinor += lineTotalMinor;

      itemSnapshots.push({
        menuItemId: dbItem._id,
        itemName: dbItem.name,
        itemImage: dbItem.primaryImage ?? dbItem.images?.[0]?.url,
        itemType: dbItem.itemType,
        basePrice: fromMinorUnits(basePriceMinor),
        basePriceMinor,
        selectedVariant: selectedVariantSnapshot,
        quantity: reqItem.quantity,
        selectedAddons: selectedAddonsSnapshot,
        unitPrice: fromMinorUnits(unitPriceMinor),
        unitPriceMinor,
        lineTotal: fromMinorUnits(lineTotalMinor),
        lineTotalMinor,
        specialInstructions: reqItem.specialInstructions?.trim() || undefined,
      });
    }

    const taxRatePercent = params.restaurantSettings?.billing?.taxRatePercent ?? 0;
    const serviceChargePercent = params.restaurantSettings?.billing?.serviceChargePercent ?? 0;

    const taxAmountMinor =
      taxRatePercent > 0 ? Math.round((subtotalMinor * taxRatePercent) / 100) : 0;
    const serviceChargeMinor =
      serviceChargePercent > 0 ? Math.round((subtotalMinor * serviceChargePercent) / 100) : 0;
    const discountAmountMinor = 0;
    const totalAmountMinor = subtotalMinor + taxAmountMinor + serviceChargeMinor - discountAmountMinor;

    return {
      items: itemSnapshots,
      subtotalMinor,
      subtotal: fromMinorUnits(subtotalMinor),
      taxRatePercent,
      taxAmountMinor,
      taxAmount: fromMinorUnits(taxAmountMinor),
      serviceChargePercent,
      serviceChargeMinor,
      serviceCharge: fromMinorUnits(serviceChargeMinor),
      discountAmountMinor,
      discountAmount: fromMinorUnits(discountAmountMinor),
      totalAmountMinor,
      totalAmount: fromMinorUnits(totalAmountMinor),
    };
  },
};
