import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { asyncHandler } from '../../utils/asyncHandler';
import { diningSectionsService } from './diningSections.service';

export const listDiningSections = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const sections = await diningSectionsService.listSections(req.tenant!.restaurantId);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Dining sections fetched successfully.',
      data: sections,
    });
  }
);

export const createDiningSection = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const section = await diningSectionsService.createSection(
      req.tenant!.restaurantId,
      req.auth!.userId,
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') }
    );

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Dining section created successfully.',
      data: {
        id: section._id.toString(),
        name: section.name,
        description: section.description,
        floor: section.floor,
        color: section.color,
        displayOrder: section.displayOrder,
        isActive: section.isActive,
      },
    });
  }
);

export const updateDiningSection = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const section = await diningSectionsService.updateSection(
      req.tenant!.restaurantId,
      String(req.params.id),
      req.auth!.userId,
      req.body,
      { ipAddress: req.ip, userAgent: req.get('user-agent') }
    );

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Dining section updated successfully.',
      data: {
        id: section._id.toString(),
        name: section.name,
        description: section.description,
        floor: section.floor,
        color: section.color,
        displayOrder: section.displayOrder,
        isActive: section.isActive,
      },
    });
  }
);

export const updateDiningSectionStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const section = await diningSectionsService.updateSection(
      req.tenant!.restaurantId,
      String(req.params.id),
      req.auth!.userId,
      { isActive: req.body.isActive },
      { ipAddress: req.ip, userAgent: req.get('user-agent') }
    );

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Dining section status updated.',
      data: { id: section._id.toString(), isActive: section.isActive },
    });
  }
);

export const deleteDiningSection = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const reassignToSectionId =
      typeof req.query.reassignToSectionId === 'string' &&
      req.query.reassignToSectionId.trim().length > 0
        ? req.query.reassignToSectionId.trim()
        : undefined;

    await diningSectionsService.deleteSection({
      restaurantId: req.tenant!.restaurantId,
      sectionId: String(req.params.id),
      reassignToSectionId,
      actorUserId: req.auth!.userId,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Dining section deleted successfully.',
      data: {},
    });
  }
);
