import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { DiningSection } from '../../models/diningSection.model';
import { Table } from '../../models/table.model';
import { auditService } from '../../services/audit.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId } from '../../utils/sanitize';
import { scopeByTenant } from '../../utils/tenantRepository';
import { runInTransaction } from '../../utils/transaction';
import { RequestClientMeta } from '../auth/auth.service';
import {
  CreateDiningSectionInput,
  UpdateDiningSectionInput,
} from './diningSections.validation';

export const diningSectionsService = {
  async listSections(restaurantId: string) {
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);

    const [sections, tableCounts] = await Promise.all([
      DiningSection.find(scopeByTenant(restaurantObjectId)).sort({
        displayOrder: 1,
        name: 1,
      }),
      Table.aggregate<{ _id: mongoose.Types.ObjectId | null; total: number; active: number }>([
        { $match: { restaurantId: restaurantObjectId } },
        {
          $group: {
            _id: '$sectionId',
            total: { $sum: 1 },
            active: { $sum: { $cond: ['$isActive', 1, 0] } },
          },
        },
      ]),
    ]);

    const countMap = new Map<string, { total: number; active: number }>();
    for (const row of tableCounts) {
      if (row._id) {
        countMap.set(row._id.toString(), { total: row.total, active: row.active });
      }
    }

    return sections.map((section) => {
      const counts = countMap.get(section._id.toString()) ?? { total: 0, active: 0 };
      return {
        id: section._id.toString(),
        name: section.name,
        description: section.description,
        floor: section.floor,
        color: section.color,
        displayOrder: section.displayOrder,
        isActive: section.isActive,
        tableCount: counts.total,
        activeTableCount: counts.active,
        createdAt: section.createdAt,
        updatedAt: section.updatedAt,
      };
    });
  },

  async createSection(
    restaurantId: string,
    actorUserId: string,
    input: CreateDiningSectionInput,
    meta: RequestClientMeta
  ) {
    const normalizedName = input.name.trim().toLowerCase();
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);

    const existing = await DiningSection.findOne(
      scopeByTenant(restaurantObjectId, { normalizedName })
    );
    if (existing) {
      throw new AppError(
        `Dining section "${input.name}" already exists`,
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_DINING_SECTION'
      );
    }

    const section = await DiningSection.create({
      restaurantId: restaurantObjectId,
      name: input.name,
      normalizedName,
      description: input.description,
      floor: input.floor,
      color: input.color,
      displayOrder: input.displayOrder,
      isActive: true,
    });

    await auditService.record({
      actorUserId,
      restaurantId: restaurantObjectId,
      action: 'dining_section.created',
      targetType: 'DiningSection',
      targetId: section._id,
      metadata: { name: section.name, ipAddress: meta.ipAddress },
    });

    return section;
  },

  async updateSection(
    restaurantId: string,
    sectionId: string,
    actorUserId: string,
    input: UpdateDiningSectionInput,
    meta: RequestClientMeta
  ) {
    const sectionObjectId = assertValidObjectId(sectionId, 'dining section ID');
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);

    const section = await DiningSection.findOne(
      scopeByTenant(restaurantObjectId, { _id: sectionObjectId })
    );

    if (!section) {
      throw new AppError(
        'Dining section not found',
        HTTP_STATUS.NOT_FOUND,
        'DINING_SECTION_NOT_FOUND'
      );
    }

    if (input.name !== undefined) {
      const nextNormalized = input.name.trim().toLowerCase();
      const dup = await DiningSection.findOne(
        scopeByTenant(restaurantObjectId, {
          normalizedName: nextNormalized,
          _id: { $ne: section._id },
        })
      );
      if (dup) {
        throw new AppError(
          `Another dining section named "${input.name}" already exists`,
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_DINING_SECTION'
        );
      }
      section.name = input.name;
      section.normalizedName = nextNormalized;
    }

    if (input.description !== undefined) section.description = input.description;
    if (input.floor !== undefined) section.floor = input.floor;
    if (input.color !== undefined) section.color = input.color;
    if (input.displayOrder !== undefined) section.displayOrder = input.displayOrder;
    if (input.isActive !== undefined) section.isActive = input.isActive;

    await section.save();

    await auditService.record({
      actorUserId,
      restaurantId: restaurantObjectId,
      action: 'dining_section.updated',
      targetType: 'DiningSection',
      targetId: section._id,
      metadata: { ipAddress: meta.ipAddress },
    });

    return section;
  },

  async deleteSection(params: {
    restaurantId: string;
    sectionId: string;
    reassignToSectionId?: string;
    actorUserId: string;
    meta: RequestClientMeta;
  }) {
    const sectionObjectId = assertValidObjectId(params.sectionId, 'dining section ID');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);

    const section = await DiningSection.findOne(
      scopeByTenant(restaurantObjectId, { _id: sectionObjectId })
    );

    if (!section) {
      throw new AppError(
        'Dining section not found',
        HTTP_STATUS.NOT_FOUND,
        'DINING_SECTION_NOT_FOUND'
      );
    }

    const assignedTablesCount = await Table.countDocuments(
      scopeByTenant(restaurantObjectId, { sectionId: section._id, isActive: true })
    );

    if (assignedTablesCount > 0 && !params.reassignToSectionId) {
      throw new AppError(
        `Cannot delete section with ${assignedTablesCount} active assigned table(s). Reassign tables first or provide reassignToSectionId.`,
        HTTP_STATUS.CONFLICT,
        'SECTION_HAS_ACTIVE_TABLES'
      );
    }

    let targetSectionId: mongoose.Types.ObjectId | null = null;
    if (params.reassignToSectionId) {
      if (params.reassignToSectionId === params.sectionId) {
        throw new AppError(
          'Cannot reassign tables to the same section being deleted',
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REASSIGNMENT_SECTION'
        );
      }
      const targetId = assertValidObjectId(params.reassignToSectionId, 'target section ID');
      const target = await DiningSection.findOne(
        scopeByTenant(restaurantObjectId, { _id: targetId, isActive: true })
      );
      if (!target) {
        throw new AppError(
          'Target reassignment section not found or inactive',
          HTTP_STATUS.NOT_FOUND,
          'DINING_SECTION_NOT_FOUND'
        );
      }
      targetSectionId = target._id;
    }

    await runInTransaction(async (session) => {
      if (targetSectionId) {
        await Table.updateMany(
          scopeByTenant(restaurantObjectId, { sectionId: section._id }),
          { $set: { sectionId: targetSectionId } },
          session ? { session } : undefined
        );
      } else {
        await Table.updateMany(
          scopeByTenant(restaurantObjectId, { sectionId: section._id }),
          { $unset: { sectionId: '' } },
          session ? { session } : undefined
        );
      }

      await DiningSection.deleteOne(
        scopeByTenant(restaurantObjectId, { _id: section._id }),
        session ? { session } : undefined
      );
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'dining_section.deleted',
      targetType: 'DiningSection',
      targetId: section._id,
      metadata: {
        reassignedTo: targetSectionId?.toString(),
        ipAddress: params.meta.ipAddress,
      },
    });
  },
};
