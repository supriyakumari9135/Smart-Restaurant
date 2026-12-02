import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { AddonGroup } from '../../models/addonGroup.model';
import { AddonOption } from '../../models/addonOption.model';
import { MenuItem } from '../../models/menuItem.model';
import { Restaurant } from '../../models/restaurant.model';
import { auditService } from '../../services/audit.service';
import { menuCacheService } from '../../services/menuCache.service';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';
import {
  CreateAddonGroupInput,
  CreateAddonOptionInput,
  UpdateAddonGroupInput,
  UpdateAddonOptionInput,
} from './menu.validation';

async function resolveRestaurantSlug(restaurantId: string): Promise<string | undefined> {
  const rest = await Restaurant.findById(restaurantId).select('slug').lean();
  return rest?.slug;
}

function validateAddonBounds(params: {
  selectionType: 'SINGLE' | 'MULTIPLE';
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
}) {
  if (params.selectionType === 'SINGLE' && params.maxSelections !== 1) {
    throw new AppError(
      'SINGLE selection addon groups must have maxSelections equal to 1',
      HTTP_STATUS.BAD_REQUEST,
      'INVALID_ADDON_SELECTION_RULES'
    );
  }
  if (params.minSelections > params.maxSelections) {
    throw new AppError(
      'minSelections cannot exceed maxSelections',
      HTTP_STATUS.BAD_REQUEST,
      'INVALID_ADDON_SELECTION_RULES'
    );
  }
  if (params.isRequired && params.minSelections < 1) {
    throw new AppError(
      'Required addon groups must have minSelections >= 1',
      HTTP_STATUS.BAD_REQUEST,
      'INVALID_ADDON_SELECTION_RULES'
    );
  }
}

export const addonService = {
  async listAddonGroups(restaurantId: string) {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const [groups, options] = await Promise.all([
      AddonGroup.find({ restaurantId: restObjectId })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
      AddonOption.find({ restaurantId: restObjectId })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
    ]);

    const optionsByGroup = new Map<string, typeof options>();
    for (const option of options) {
      const gid = option.addonGroupId.toString();
      const bucket = optionsByGroup.get(gid) ?? [];
      bucket.push(option);
      optionsByGroup.set(gid, bucket);
    }

    return groups.map((group) => ({
      id: group._id.toString(),
      restaurantId: group.restaurantId.toString(),
      name: group.name,
      description: group.description,
      selectionType: group.selectionType,
      minSelections: group.minSelections,
      maxSelections: group.maxSelections,
      isRequired: group.isRequired,
      isActive: group.isActive,
      displayOrder: group.displayOrder,
      options: (optionsByGroup.get(group._id.toString()) ?? []).map((opt) => ({
        id: opt._id.toString(),
        addonGroupId: opt.addonGroupId.toString(),
        name: opt.name,
        description: opt.description,
        price: opt.price,
        isAvailable: opt.isAvailable,
        displayOrder: opt.displayOrder,
      })),
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    }));
  },

  async getAddonGroupById(restaurantId: string, groupId: string) {
    assertValidObjectId(groupId, 'groupId');
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const groupObjectId = new mongoose.Types.ObjectId(groupId);

    const [group, options] = await Promise.all([
      AddonGroup.findOne({ _id: groupObjectId, restaurantId: restObjectId }).lean(),
      AddonOption.find({ addonGroupId: groupObjectId, restaurantId: restObjectId })
        .sort({ displayOrder: 1, name: 1 })
        .lean(),
    ]);

    if (!group) {
      throw new AppError('Addon group not found', HTTP_STATUS.NOT_FOUND, 'ADDON_GROUP_NOT_FOUND');
    }

    return {
      id: group._id.toString(),
      restaurantId: group.restaurantId.toString(),
      name: group.name,
      description: group.description,
      selectionType: group.selectionType,
      minSelections: group.minSelections,
      maxSelections: group.maxSelections,
      isRequired: group.isRequired,
      isActive: group.isActive,
      displayOrder: group.displayOrder,
      options: options.map((opt) => ({
        id: opt._id.toString(),
        addonGroupId: opt.addonGroupId.toString(),
        name: opt.name,
        description: opt.description,
        price: opt.price,
        isAvailable: opt.isAvailable,
        displayOrder: opt.displayOrder,
      })),
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    };
  },

  async createAddonGroup(params: {
    restaurantId: string;
    actorUserId: string;
    input: CreateAddonGroupInput;
  }) {
    validateAddonBounds(params.input);

    const group = await AddonGroup.create({
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
      name: params.input.name,
      description: params.input.description,
      selectionType: params.input.selectionType,
      minSelections: params.input.minSelections,
      maxSelections: params.input.maxSelections,
      isRequired: params.input.isRequired,
      isActive: params.input.isActive,
      displayOrder: params.input.displayOrder,
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.addon_group_created',
      targetType: 'AddonGroup',
      targetId: group._id,
      metadata: {
        name: group.name,
        selectionType: group.selectionType,
        isRequired: group.isRequired,
      },
    });

    return this.getAddonGroupById(params.restaurantId, group._id.toString());
  },

  async updateAddonGroup(params: {
    restaurantId: string;
    groupId: string;
    actorUserId: string;
    input: UpdateAddonGroupInput;
  }) {
    assertValidObjectId(params.groupId, 'groupId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const group = await AddonGroup.findOne({
      _id: new mongoose.Types.ObjectId(params.groupId),
      restaurantId: restObjectId,
    });

    if (!group) {
      throw new AppError('Addon group not found', HTTP_STATUS.NOT_FOUND, 'ADDON_GROUP_NOT_FOUND');
    }

    const nextSelectionType = params.input.selectionType ?? group.selectionType;
    const nextMaxSelections =
      nextSelectionType === 'SINGLE'
        ? 1
        : params.input.maxSelections ?? group.maxSelections;
    const nextIsRequired = params.input.isRequired ?? group.isRequired;
    const nextMinSelections =
      params.input.minSelections ?? (nextIsRequired && group.minSelections === 0 ? 1 : group.minSelections);

    validateAddonBounds({
      selectionType: nextSelectionType,
      minSelections: nextMinSelections,
      maxSelections: nextMaxSelections,
      isRequired: nextIsRequired,
    });

    if (params.input.name !== undefined) group.name = params.input.name;
    if (params.input.description !== undefined) group.description = params.input.description;
    group.selectionType = nextSelectionType;
    group.minSelections = nextMinSelections;
    group.maxSelections = nextMaxSelections;
    group.isRequired = nextIsRequired;
    if (params.input.isActive !== undefined) group.isActive = params.input.isActive;
    if (params.input.displayOrder !== undefined) group.displayOrder = params.input.displayOrder;

    await group.save();
    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.addon_group_updated',
      targetType: 'AddonGroup',
      targetId: group._id,
      metadata: { name: group.name },
    });

    const slug = await resolveRestaurantSlug(params.restaurantId);
    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.MENU_ITEM_UPDATED, {
      addonGroupId: group._id.toString(),
    });
    realtimeService.emitToPublicMenu(slug, SOCKET_EVENTS.MENU_ITEM_UPDATED, {
      addonGroupUpdated: true,
    });

    return this.getAddonGroupById(params.restaurantId, group._id.toString());
  },

  async deleteAddonGroup(params: {
    restaurantId: string;
    groupId: string;
    actorUserId: string;
  }) {
    assertValidObjectId(params.groupId, 'groupId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const groupObjectId = new mongoose.Types.ObjectId(params.groupId);

    const groupName = await runInTransaction(async (session) => {
      const group = await AddonGroup.findOne({
        _id: groupObjectId,
        restaurantId: restObjectId,
      }).session(session);

      if (!group) {
        throw new AppError('Addon group not found', HTTP_STATUS.NOT_FOUND, 'ADDON_GROUP_NOT_FOUND');
      }

      await AddonOption.deleteMany(
        { addonGroupId: group._id, restaurantId: restObjectId },
        { session }
      );
      await MenuItem.updateMany(
        { restaurantId: restObjectId, addonGroupIds: group._id },
        { $pull: { addonGroupIds: group._id } },
        { session }
      );
      await AddonGroup.deleteOne({ _id: group._id, restaurantId: restObjectId }, { session });
      return group.name;
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.addon_group_deleted',
      targetType: 'AddonGroup',
      targetId: params.groupId,
      metadata: { name: groupName },
    });

    return { deletedId: params.groupId };
  },

  async createAddonOption(params: {
    restaurantId: string;
    groupId: string;
    actorUserId: string;
    input: CreateAddonOptionInput;
  }) {
    assertValidObjectId(params.groupId, 'groupId');
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const group = await AddonGroup.findOne({
      _id: new mongoose.Types.ObjectId(params.groupId),
      restaurantId: restObjectId,
    });

    if (!group) {
      throw new AppError('Addon group not found', HTTP_STATUS.NOT_FOUND, 'ADDON_GROUP_NOT_FOUND');
    }

    const option = await AddonOption.create({
      restaurantId: restObjectId,
      addonGroupId: group._id,
      name: params.input.name,
      description: params.input.description,
      price: params.input.price,
      isAvailable: params.input.isAvailable,
      displayOrder: params.input.displayOrder,
    });

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.addon_option_created',
      targetType: 'AddonOption',
      targetId: option._id,
      metadata: { groupId: group._id.toString(), name: option.name, price: option.price },
    });

    return {
      id: option._id.toString(),
      addonGroupId: option.addonGroupId.toString(),
      name: option.name,
      description: option.description,
      price: option.price,
      isAvailable: option.isAvailable,
      displayOrder: option.displayOrder,
    };
  },

  async updateAddonOption(params: {
    restaurantId: string;
    groupId: string;
    optionId: string;
    actorUserId: string;
    input: UpdateAddonOptionInput;
  }) {
    assertValidObjectId(params.groupId, 'groupId');
    assertValidObjectId(params.optionId, 'optionId');

    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const option = await AddonOption.findOne({
      _id: new mongoose.Types.ObjectId(params.optionId),
      addonGroupId: new mongoose.Types.ObjectId(params.groupId),
      restaurantId: restObjectId,
    });

    if (!option) {
      throw new AppError('Addon option not found', HTTP_STATUS.NOT_FOUND, 'ADDON_OPTION_NOT_FOUND');
    }

    if (params.input.name !== undefined) option.name = params.input.name;
    if (params.input.description !== undefined) option.description = params.input.description;
    if (params.input.price !== undefined) option.price = params.input.price;
    if (params.input.isAvailable !== undefined) option.isAvailable = params.input.isAvailable;
    if (params.input.displayOrder !== undefined) option.displayOrder = params.input.displayOrder;

    await option.save();
    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.addon_option_updated',
      targetType: 'AddonOption',
      targetId: option._id,
      metadata: {
        groupId: option.addonGroupId.toString(),
        name: option.name,
        price: option.price,
        isAvailable: option.isAvailable,
      },
    });

    return {
      id: option._id.toString(),
      addonGroupId: option.addonGroupId.toString(),
      name: option.name,
      description: option.description,
      price: option.price,
      isAvailable: option.isAvailable,
      displayOrder: option.displayOrder,
    };
  },

  async deleteAddonOption(params: {
    restaurantId: string;
    groupId: string;
    optionId: string;
    actorUserId: string;
  }) {
    assertValidObjectId(params.groupId, 'groupId');
    assertValidObjectId(params.optionId, 'optionId');

    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const deleted = await AddonOption.findOneAndDelete({
      _id: new mongoose.Types.ObjectId(params.optionId),
      addonGroupId: new mongoose.Types.ObjectId(params.groupId),
      restaurantId: restObjectId,
    });

    if (!deleted) {
      throw new AppError('Addon option not found', HTTP_STATUS.NOT_FOUND, 'ADDON_OPTION_NOT_FOUND');
    }

    menuCacheService.invalidateRestaurant(params.restaurantId);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: params.restaurantId,
      action: 'menu.addon_option_deleted',
      targetType: 'AddonOption',
      targetId: deleted._id,
      metadata: { groupId: deleted.addonGroupId.toString(), name: deleted.name },
    });

    return { deletedId: deleted._id.toString() };
  },
};
