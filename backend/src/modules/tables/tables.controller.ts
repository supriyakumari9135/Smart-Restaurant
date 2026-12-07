import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { TableStatus } from '../../models/table.model';
import { asyncHandler } from '../../utils/asyncHandler';
import { tablesService } from './tables.service';

export const listTables = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    page?: number;
    limit?: number;
    search?: string;
    floor?: string;
    sectionId?: string;
    status?: TableStatus;
    isActive?: boolean;
  };

  const result = await tablesService.listTables({
    restaurantId: req.tenant!.restaurantId,
    page: query.page ?? 1,
    limit: query.limit ?? 24,
    search: query.search,
    floor: query.floor,
    sectionId: query.sectionId,
    status: query.status,
    isActive: query.isActive,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Tables fetched successfully.',
    data: result.items,
    meta: result.meta,
  });
});

export const listTableFloors = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const floors = await tablesService.listFloors(req.tenant!.restaurantId);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Table floors fetched successfully.',
    data: floors,
  });
});

export const createTable = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const table = await tablesService.createTable({
    restaurantId: req.tenant!.restaurantId,
    actorUserId: req.auth!.userId,
    tableNumber: req.body.tableNumber,
    displayName: req.body.displayName,
    capacity: req.body.capacity,
    sectionId: req.body.sectionId,
    floor: req.body.floor,
    description: req.body.description,
    meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
  });

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message: 'Table created successfully.',
    data: { table },
  });
});

export const bulkCreateTables = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await tablesService.bulkCreateTables({
      restaurantId: req.tenant!.restaurantId,
      actorUserId: req.auth!.userId,
      startNumber: req.body.startNumber,
      endNumber: req.body.endNumber,
      prefix: req.body.prefix,
      zeroPad: req.body.zeroPad,
      defaultCapacity: req.body.defaultCapacity,
      floor: req.body.floor,
      sectionId: req.body.sectionId,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: `Bulk creation complete: ${result.createdCount} created, ${result.skippedCount} skipped.`,
      data: result,
    });
  }
);

export const getTableById = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await tablesService.getTableById(
    req.tenant!.restaurantId,
    String(req.params.id)
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Table details loaded.',
    data: result,
  });
});

export const updateTable = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const table = await tablesService.updateTable({
    restaurantId: req.tenant!.restaurantId,
    tableId: String(req.params.id),
    actorUserId: req.auth!.userId,
    input: req.body,
    meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Table updated successfully.',
    data: { table },
  });
});

export const updateTableStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const table = await tablesService.updateTableStatus({
      restaurantId: req.tenant!.restaurantId,
      tableId: String(req.params.id),
      actorUserId: req.auth!.userId,
      status: req.body.status,
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Table status updated.',
      data: { table },
    });
  }
);

export const deleteTable = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const permanent = String(req.query.permanent ?? '').toLowerCase() === 'true';
  const result = await tablesService.deleteOrDeactivateTable({
    restaurantId: req.tenant!.restaurantId,
    tableId: String(req.params.id),
    actorUserId: req.auth!.userId,
    permanent,
    meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message:
      result.mode === 'deactivated'
        ? 'Table deactivated to preserve historical dining records.'
        : 'Table and QR code permanently deleted.',
    data: result,
  });
});

export const listActiveSessions = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const sessions = await tablesService.listActiveSessions(req.tenant!.restaurantId);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Active table sessions loaded.',
      data: sessions,
    });
  }
);

export const openTableSession = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const session = await tablesService.openSession({
      restaurantId: req.tenant!.restaurantId,
      tableId: String(req.params.id),
      actorUserId: req.auth!.userId,
      guestCount: req.body.guestCount,
      guestName: req.body.guestName,
      notes: req.body.notes,
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Table session opened.',
      data: { session },
    });
  }
);

export const closeTableSession = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await tablesService.closeSession({
      restaurantId: req.tenant!.restaurantId,
      tableId: String(req.params.id),
      sessionId: String(req.params.sessionId),
      actorUserId: req.auth!.userId,
      notes: req.body.notes,
      forceOverride: req.body.forceOverride,
      overrideReason: req.body.overrideReason,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Table session closed.',
      data: result,
    });
  }
);

export const markTableCleaned = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const table = await tablesService.markTableCleaned({
      restaurantId: req.tenant!.restaurantId,
      tableId: String(req.params.id),
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Table marked cleaned and available.',
      data: { table },
    });
  }
);

export const listReservations = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      page?: number;
      limit?: number;
      status?: string;
      tableId?: string;
    };

    const result = await tablesService.listReservations({
      restaurantId: req.tenant!.restaurantId,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      status: query.status,
      tableId: query.tableId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Reservations loaded.',
      data: result.items,
      meta: result.meta,
    });
  }
);

export const createReservation = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const reservation = await tablesService.createReservation({
      restaurantId: req.tenant!.restaurantId,
      tableId: String(req.params.id),
      actorUserId: req.auth!.userId,
      customerName: req.body.customerName,
      customerPhone: req.body.customerPhone,
      customerEmail: req.body.customerEmail,
      partySize: req.body.partySize,
      reservedFor: req.body.reservedFor,
      durationMinutes: req.body.durationMinutes,
      notes: req.body.notes,
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Table reservation created.',
      data: { reservation },
    });
  }
);

export const updateReservationStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const reservation = await tablesService.updateReservationStatus({
      restaurantId: req.tenant!.restaurantId,
      reservationId: String(req.params.reservationId),
      actorUserId: req.auth!.userId,
      status: req.body.status,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Reservation status updated.',
      data: { reservation },
    });
  }
);

export const getTableHistory = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as { page?: number; limit?: number };
  const result = await tablesService.getTableHistory({
    restaurantId: req.tenant!.restaurantId,
    tableId: String(req.params.id),
    page: query.page ?? 1,
    limit: query.limit ?? 20,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Table activity history loaded.',
    data: result.items,
    meta: result.meta,
  });
});

function extractRequestOrigin(req: Request): string | undefined {
  const origin = req.get('origin')?.trim();
  if (origin) {
    return origin;
  }
  const referer = req.get('referer')?.trim();
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export const listTablesWithQr = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await tablesService.listTablesWithQr({
      restaurantId: req.tenant!.restaurantId,
      search: typeof req.query.search === 'string' ? req.query.search.trim() : undefined,
      floor: typeof req.query.floor === 'string' ? req.query.floor.trim() : undefined,
      sectionId: typeof req.query.sectionId === 'string' ? req.query.sectionId.trim() : undefined,
      requestOrigin: extractRequestOrigin(req),
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'QR codes fetched successfully.',
      data: result,
    });
  }
);

export const downloadTableQr = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const format = req.query.format === 'svg' ? 'svg' : 'png';
  const result = await tablesService.downloadTableQr({
    restaurantId: req.tenant!.restaurantId,
    tableId: String(req.params.id),
    format,
    requestOrigin: extractRequestOrigin(req),
  });

  res.setHeader('Content-Type', result.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
  res.status(HTTP_STATUS.OK).send(result.data);
});

export const regenerateTableQr = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await tablesService.regenerateQrToken({
      restaurantId: req.tenant!.restaurantId,
      tableId: String(req.params.id),
      actorUserId: req.auth!.userId,
      requestOrigin: extractRequestOrigin(req),
      meta: { ipAddress: req.ip, userAgent: req.get('user-agent') },
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'QR code regenerated and previous QR invalidated.',
      data: result,
    });
  }
);
