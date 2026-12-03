import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { User } from '../../models/user.model';
import { asyncHandler } from '../../utils/asyncHandler';
import { verifyAccessToken } from '../../utils/jwt';
import { formatSessionPayload, setAuthCookies } from '../auth/auth.controller';
import { staffService } from './staff.service';

export const listStaff = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    page?: number;
    limit?: number;
    status?: string;
    role?: string;
    search?: string;
  };

  const result = await staffService.listStaff({
    restaurantId: req.tenant!.restaurantId,
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    status: query.status,
    role: query.role,
    search: query.search,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Restaurant staff fetched successfully.',
    data: result.items,
    meta: result.meta,
  });
});

export const createInvitation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await staffService.createInvitation({
      restaurantId: req.tenant!.restaurantId,
      restaurantName: req.tenant!.restaurant.name,
      actorUser: req.auth!.user,
      actorRole: req.tenant!.role,
      email: req.body.email,
      staffName: req.body.staffName,
      role: req.body.role,
      message: req.body.message,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Staff invitation created successfully.',
      data: result,
    });
  }
);

export const listInvitations = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    page?: number;
    limit?: number;
    status?: string;
  };

  const result = await staffService.listInvitations({
    restaurantId: req.tenant!.restaurantId,
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    status: query.status,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Staff invitations fetched successfully.',
    data: result.items,
    meta: result.meta,
  });
});

export const inspectInvitation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const token = String(req.query.token ?? '').trim();
    const details = await staffService.inspectInvitation(token);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Invitation details loaded.',
      data: details,
    });
  }
);

export const acceptInvitation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    let authenticatedUser;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = verifyAccessToken(authHeader.slice(7).trim());
        authenticatedUser = (await User.findById(decoded.sub)) ?? undefined;
      } catch {
        authenticatedUser = undefined;
      }
    }

    const session = await staffService.acceptInvitation({
      token: req.body.token,
      name: req.body.name,
      phone: req.body.phone,
      password: req.body.password,
      authenticatedUser,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    setAuthCookies(res, session.rawRefreshToken, session.refreshExpiresAt);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Invitation accepted successfully.',
      data: formatSessionPayload(session),
    });
  }
);

export const resendInvitation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await staffService.resendInvitation({
      restaurantId: req.tenant!.restaurantId,
      restaurantName: req.tenant!.restaurant.name,
      invitationId: req.body.invitationId,
      actorUser: req.auth!.user,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Invitation resent successfully.',
      data: result,
    });
  }
);

export const revokeInvitation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    await staffService.revokeInvitation({
      restaurantId: req.tenant!.restaurantId,
      invitationId: String(req.params.id),
      actorUserId: req.auth!.userId,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Invitation revoked successfully.',
      data: {},
    });
  }
);

export const updateStaffRole = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const membership = await staffService.updateStaffRole({
    restaurantId: req.tenant!.restaurantId,
    membershipId: String(req.params.id),
    actorUserId: req.auth!.userId,
    newRole: req.body.role,
    meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Staff role updated successfully.',
    data: {
      id: membership._id.toString(),
      role: membership.role,
      permissions: membership.permissions,
    },
  });
});

export const updateStaffPermissions = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await staffService.updateStaffPermissions({
      restaurantId: req.tenant!.restaurantId,
      membershipId: String(req.params.id),
      actorUserId: req.auth!.userId,
      permissions: req.body.permissions ?? [],
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Staff custom permissions updated successfully.',
      data: result,
    });
  }
);

export const updateStaffStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const membership = await staffService.updateStaffStatus({
      restaurantId: req.tenant!.restaurantId,
      membershipId: String(req.params.id),
      actorUserId: req.auth!.userId,
      status: req.body.status,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Staff membership status updated successfully.',
      data: {
        id: membership._id.toString(),
        status: membership.status,
      },
    });
  }
);

export const updateStaffAssignments = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await staffService.updateStaffAssignments({
      restaurantId: req.tenant!.restaurantId,
      membershipId: String(req.params.id),
      actorUserId: req.auth!.userId,
      assignedSectionIds: req.body.assignedSectionIds ?? [],
      assignedTableIds: req.body.assignedTableIds ?? [],
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Staff table/section assignments updated successfully.',
      data: result,
    });
  }
);

export const getServingQueue = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await staffService.getServingQueue({
    restaurantId: req.tenant!.restaurantId,
    userId: req.auth!.userId,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Serving queue fetched successfully.',
    data: result,
  });
});

export const listStaffTasks = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    status?: 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
    taskType?: 'SERVING' | 'CLEANING' | 'ASSISTANCE' | 'OTHER';
    assignedToMe?: boolean;
  };

  const result = await staffService.listStaffTasks({
    restaurantId: req.tenant!.restaurantId,
    userId: req.auth!.userId,
    status: query.status,
    taskType: query.taskType,
    assignedToMe: query.assignedToMe,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Staff tasks fetched successfully.',
    data: result,
  });
});

export const createStaffTask = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await staffService.createStaffTask({
    restaurantId: req.tenant!.restaurantId,
    actorUserId: req.auth!.userId,
    taskType: req.body.taskType,
    title: req.body.title,
    description: req.body.description,
    tableId: req.body.tableId,
    assignedToUserId: req.body.assignedToUserId,
    priority: req.body.priority,
  });

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Staff task created successfully.',
    data: result,
  });
});

export const updateStaffTaskStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await staffService.updateStaffTaskStatus({
      restaurantId: req.tenant!.restaurantId,
      taskId: String(req.params.id),
      actorUserId: req.auth!.userId,
      actorName: req.auth!.user.name,
      status: req.body.status,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Staff task updated successfully.',
      data: result,
    });
  }
);
