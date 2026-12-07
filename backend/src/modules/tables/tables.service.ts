import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { Bill } from '../../models/bill.model';
import { DiningSection, IDiningSection } from '../../models/diningSection.model';
import { Order } from '../../models/order.model';
import { Reservation } from '../../models/reservation.model';
import { Restaurant } from '../../models/restaurant.model';
import { ITable, Table, TableStatus } from '../../models/table.model';
import { TableActivityLog } from '../../models/tableActivityLog.model';
import { TableSession } from '../../models/tableSession.model';
import { auditService } from '../../services/audit.service';
import { entitlementService } from '../../services/entitlement.service';
import { qrService } from '../../services/qr.service';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId } from '../../utils/sanitize';
import { scopeByTenant } from '../../utils/tenantRepository';
import { runInTransaction } from '../../utils/transaction';
import { RequestClientMeta } from '../auth/auth.service';
import { restaurantsService } from '../restaurants/restaurants.service';

async function recordTableActivity(params: {
  restaurantId: mongoose.Types.ObjectId;
  tableId: mongoose.Types.ObjectId;
  actorUserId?: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  details?: Record<string, unknown>;
}) {
  await TableActivityLog.create({
    restaurantId: params.restaurantId,
    tableId: params.tableId,
    actorUserId: params.actorUserId
      ? new mongoose.Types.ObjectId(params.actorUserId)
      : undefined,
    action: params.action,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus,
    details: params.details,
    timestamp: new Date(),
  });
}

async function resolveSectionForTenant(
  restaurantObjectId: mongoose.Types.ObjectId,
  sectionId?: string
): Promise<IDiningSection | null> {
  if (!sectionId) {
    return null;
  }
  const sectionObjectId = assertValidObjectId(sectionId, 'dining section ID');
  const section = await DiningSection.findOne(
    scopeByTenant(restaurantObjectId, { _id: sectionObjectId })
  );
  if (!section) {
    throw new AppError(
      'Dining section not found in this restaurant',
      HTTP_STATUS.NOT_FOUND,
      'DINING_SECTION_NOT_FOUND'
    );
  }
  return section;
}

function serializeTable(table: ITable, sectionMap?: Map<string, IDiningSection>) {
  const sectionDoc =
    table.sectionId && sectionMap ? sectionMap.get(table.sectionId.toString()) : undefined;

  return {
    id: table._id.toString(),
    tableNumber: table.tableNumber,
    displayName: table.displayName,
    capacity: table.capacity,
    sectionId: table.sectionId?.toString() ?? null,
    section: sectionDoc
      ? {
          id: sectionDoc._id.toString(),
          name: sectionDoc.name,
          color: sectionDoc.color,
          floor: sectionDoc.floor,
        }
      : null,
    floor: table.floor,
    qrVersion: table.qrVersion,
    status: table.status,
    isActive: table.isActive,
    description: table.description,
    createdAt: table.createdAt,
    updatedAt: table.updatedAt,
  };
}

export const tablesService = {
  async listTables(params: {
    restaurantId: string;
    page: number;
    limit: number;
    search?: string;
    floor?: string;
    sectionId?: string;
    status?: TableStatus;
    isActive?: boolean;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = {};

    if (params.floor) filter.floor = params.floor;
    if (params.status) filter.status = params.status;
    if (params.isActive !== undefined) filter.isActive = params.isActive;
    if (params.sectionId) {
      filter.sectionId = assertValidObjectId(params.sectionId, 'dining section ID');
    }
    if (params.search) {
      filter.$or = [
        { tableNumber: { $regex: params.search, $options: 'i' } },
        { displayName: { $regex: params.search, $options: 'i' } },
        { floor: { $regex: params.search, $options: 'i' } },
      ];
    }

    const scopedFilter = scopeByTenant(restaurantObjectId, filter);
    const skip = (params.page - 1) * params.limit;

    const [tables, total, sections, activeSessions] = await Promise.all([
      Table.find(scopedFilter).sort({ floor: 1, tableNumber: 1 }).skip(skip).limit(params.limit),
      Table.countDocuments(scopedFilter),
      DiningSection.find(scopeByTenant(restaurantObjectId)),
      TableSession.find(scopeByTenant(restaurantObjectId, { status: 'ACTIVE' })),
    ]);

    const sectionMap = new Map(sections.map((s) => [s._id.toString(), s]));
    const activeSessionMap = new Map<string, { id: string; guestCount: number; openedAt: Date }>();
    for (const s of activeSessions) {
      activeSessionMap.set(s.tableId.toString(), {
        id: s._id.toString(),
        guestCount: s.guestCount,
        openedAt: s.openedAt,
      });
    }

    return {
      items: tables.map((t) => ({
        ...serializeTable(t, sectionMap),
        activeSession: activeSessionMap.get(t._id.toString()) ?? null,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async listFloors(restaurantId: string) {
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);
    const summary = await Table.aggregate<{
      _id: string;
      total: number;
      available: number;
      occupied: number;
    }>([
      { $match: { restaurantId: restaurantObjectId, isActive: true } },
      {
        $group: {
          _id: '$floor',
          total: { $sum: 1 },
          available: { $sum: { $cond: [{ $eq: ['$status', 'AVAILABLE'] }, 1, 0] } },
          occupied: {
            $sum: {
              $cond: [
                { $in: ['$status', ['OCCUPIED', 'ORDERING', 'SERVING', 'BILL_REQUESTED']] },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return summary.map((row) => ({
      floor: row._id,
      total: row.total,
      available: row.available,
      occupied: row.occupied,
    }));
  },

  async createTable(params: {
    restaurantId: string;
    actorUserId: string;
    tableNumber: string;
    displayName?: string;
    capacity: number;
    sectionId?: string;
    floor: string;
    description?: string;
    meta: RequestClientMeta;
  }) {
    await entitlementService.assertResourceQuota(params.restaurantId, 'TABLES');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const existing = await Table.findOne(
      scopeByTenant(restaurantObjectId, { tableNumber: params.tableNumber })
    );
    if (existing) {
      throw new AppError(
        `Table "${params.tableNumber}" already exists in this restaurant`,
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_TABLE_NUMBER'
      );
    }

    const section = await resolveSectionForTenant(restaurantObjectId, params.sectionId);
    const qr = qrService.issueQrCredentials();

    const table = await Table.create({
      restaurantId: restaurantObjectId,
      tableNumber: params.tableNumber,
      displayName: params.displayName ?? `Table ${params.tableNumber}`,
      capacity: params.capacity,
      sectionId: section?._id,
      floor: section ? section.floor : params.floor,
      qrToken: qr.tokenHash,
      qrTokenCiphertext: qr.tokenCiphertext,
      qrVersion: 1,
      status: 'AVAILABLE',
      isActive: true,
      description: params.description,
      createdBy: new mongoose.Types.ObjectId(params.actorUserId),
      updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    await recordTableActivity({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      actorUserId: params.actorUserId,
      action: 'TABLE_CREATED',
      newStatus: table.status,
      details: { tableNumber: table.tableNumber, capacity: table.capacity },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'table.created',
      targetType: 'Table',
      targetId: table._id,
      metadata: { tableNumber: table.tableNumber, ipAddress: params.meta.ipAddress },
    });

    const sectionMap = section ? new Map([[section._id.toString(), section]]) : undefined;
    return serializeTable(table, sectionMap);
  },

  async bulkCreateTables(params: {
    restaurantId: string;
    actorUserId: string;
    startNumber: number;
    endNumber: number;
    prefix: string;
    zeroPad: boolean;
    defaultCapacity: number;
    floor: string;
    sectionId?: string;
    meta: RequestClientMeta;
  }) {
    await entitlementService.assertResourceQuota(params.restaurantId, 'TABLES');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const section = await resolveSectionForTenant(restaurantObjectId, params.sectionId);

    const candidateNumbers: string[] = [];
    for (let num = params.startNumber; num <= params.endNumber; num += 1) {
      const formattedNum = params.zeroPad ? String(num).padStart(2, '0') : String(num);
      candidateNumbers.push(`${params.prefix}${formattedNum}`);
    }

    const existingTables = await Table.find(
      scopeByTenant(restaurantObjectId, { tableNumber: { $in: candidateNumbers } })
    ).select('tableNumber');
    const existingSet = new Set(existingTables.map((t) => t.tableNumber));

    const created: ReturnType<typeof serializeTable>[] = [];
    const skipped: { tableNumber: string; reason: string }[] = [];

    const docsToInsert: Partial<ITable>[] = [];
    for (const tableNumber of candidateNumbers) {
      if (existingSet.has(tableNumber)) {
        skipped.push({ tableNumber, reason: 'Already exists' });
        continue;
      }

      const qr = qrService.issueQrCredentials();
      docsToInsert.push({
        restaurantId: restaurantObjectId,
        tableNumber,
        displayName: `Table ${tableNumber}`,
        capacity: params.defaultCapacity,
        sectionId: section?._id,
        floor: section ? section.floor : params.floor,
        qrToken: qr.tokenHash,
        qrTokenCiphertext: qr.tokenCiphertext,
        qrVersion: 1,
        status: 'AVAILABLE',
        isActive: true,
        createdBy: new mongoose.Types.ObjectId(params.actorUserId),
        updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
      });
    }

    if (docsToInsert.length > 0) {
      const inserted = await Table.insertMany(docsToInsert);
      const sectionMap = section ? new Map([[section._id.toString(), section]]) : undefined;

      for (const tbl of inserted) {
        created.push(serializeTable(tbl as unknown as ITable, sectionMap));
      }

      await TableActivityLog.insertMany(
        inserted.map((tbl) => ({
          restaurantId: restaurantObjectId,
          tableId: tbl._id,
          actorUserId: new mongoose.Types.ObjectId(params.actorUserId),
          action: 'TABLE_CREATED',
          newStatus: 'AVAILABLE',
          details: { bulkCreated: true, tableNumber: tbl.tableNumber },
          timestamp: new Date(),
        }))
      );

      await auditService.record({
        actorUserId: params.actorUserId,
        restaurantId: restaurantObjectId,
        action: 'table.bulk_created',
        targetType: 'Table',
        metadata: {
          createdCount: created.length,
          skippedCount: skipped.length,
          ipAddress: params.meta.ipAddress,
        },
      });
    }

    return {
      createdCount: created.length,
      skippedCount: skipped.length,
      created,
      skipped,
    };
  },

  async getTableById(restaurantId: string, tableId: string) {
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);
    const tableObjectId = assertValidObjectId(tableId, 'table ID');

    const table = await Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId }));
    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    const [section, activeSession, upcomingReservations, recentHistory] = await Promise.all([
      table.sectionId
        ? DiningSection.findOne(scopeByTenant(restaurantObjectId, { _id: table.sectionId }))
        : null,
      TableSession.findOne(
        scopeByTenant(restaurantObjectId, { tableId: table._id, status: 'ACTIVE' })
      ),
      Reservation.find(
        scopeByTenant(restaurantObjectId, {
          tableId: table._id,
          status: { $in: ['PENDING', 'CONFIRMED', 'SEATED'] },
        })
      ).sort({ reservedFor: 1 }),
      TableActivityLog.find(scopeByTenant(restaurantObjectId, { tableId: table._id }))
        .sort({ timestamp: -1 })
        .limit(20),
    ]);

    const sectionMap = section ? new Map([[section._id.toString(), section]]) : undefined;

    return {
      table: serializeTable(table, sectionMap),
      activeSession,
      upcomingReservations,
      recentHistory,
    };
  },

  async updateTable(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
    input: {
      tableNumber?: string;
      displayName?: string;
      capacity?: number;
      sectionId?: string;
      floor?: string;
      description?: string;
      isActive?: boolean;
    };
    meta: RequestClientMeta;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const table = await Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId }));
    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    if (params.input.tableNumber && params.input.tableNumber !== table.tableNumber) {
      const dup = await Table.findOne(
        scopeByTenant(restaurantObjectId, {
          tableNumber: params.input.tableNumber,
          _id: { $ne: table._id },
        })
      );
      if (dup) {
        throw new AppError(
          `Table "${params.input.tableNumber}" already exists`,
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_TABLE_NUMBER'
        );
      }
      table.tableNumber = params.input.tableNumber;
    }

    if (params.input.displayName !== undefined) table.displayName = params.input.displayName;
    if (params.input.capacity !== undefined) table.capacity = params.input.capacity;
    if (params.input.description !== undefined) table.description = params.input.description;

    let resolvedSection: IDiningSection | null = null;
    if (params.input.sectionId !== undefined) {
      resolvedSection = await resolveSectionForTenant(
        restaurantObjectId,
        params.input.sectionId
      );
      table.sectionId = resolvedSection?._id;
      if (resolvedSection && !params.input.floor) {
        table.floor = resolvedSection.floor;
      }
    }
    if (params.input.floor !== undefined) table.floor = params.input.floor;

    if (params.input.isActive !== undefined) {
      table.isActive = params.input.isActive;
      if (!params.input.isActive) {
        table.status = 'INACTIVE';
      } else if (table.status === 'INACTIVE') {
        table.status = 'AVAILABLE';
      }
    }

    table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await table.save();

    await recordTableActivity({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      actorUserId: params.actorUserId,
      action: 'TABLE_UPDATED',
      newStatus: table.status,
      details: { tableNumber: table.tableNumber, capacity: table.capacity },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'table.updated',
      targetType: 'Table',
      targetId: table._id,
      metadata: { ipAddress: params.meta.ipAddress },
    });

    const sectionMap = resolvedSection
      ? new Map([[resolvedSection._id.toString(), resolvedSection]])
      : undefined;
    return serializeTable(table, sectionMap);
  },

  async updateTableStatus(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
    status: TableStatus;
    meta: RequestClientMeta;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const table = await Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId }));
    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    const previousStatus = table.status;
    table.status = params.status;
    if (params.status === 'INACTIVE') {
      table.isActive = false;
    } else if (!table.isActive) {
      table.isActive = true;
    }
    table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await table.save();

    await recordTableActivity({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      actorUserId: params.actorUserId,
      action: 'STATUS_CHANGED',
      previousStatus,
      newStatus: table.status,
    });

    return serializeTable(table);
  },

  async deleteOrDeactivateTable(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
    permanent?: boolean;
    meta: RequestClientMeta;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const table = await Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId }));
    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    const [activeSessionCount, activeReservationCount, historicalSessionCount, historicalReservationCount] =
      await Promise.all([
        TableSession.countDocuments(
          scopeByTenant(restaurantObjectId, { tableId: table._id, status: 'ACTIVE' })
        ),
        Reservation.countDocuments(
          scopeByTenant(restaurantObjectId, {
            tableId: table._id,
            status: { $in: ['PENDING', 'CONFIRMED', 'SEATED'] },
          })
        ),
        TableSession.countDocuments(
          scopeByTenant(restaurantObjectId, { tableId: table._id })
        ),
        Reservation.countDocuments(
          scopeByTenant(restaurantObjectId, { tableId: table._id })
        ),
      ]);

    if (activeSessionCount > 0 || activeReservationCount > 0) {
      throw new AppError(
        'Cannot delete or deactivate a table with an active dining session or pending/confirmed reservation',
        HTTP_STATUS.CONFLICT,
        'TABLE_HAS_ACTIVE_ACTIVITY'
      );
    }

    if (!params.permanent && (historicalSessionCount > 0 || historicalReservationCount > 0)) {
      // Preserve historical records via soft deactivation when permanent delete is not requested
      const previousStatus = table.status;
      table.isActive = false;
      table.status = 'INACTIVE';
      table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
      await table.save();

      await recordTableActivity({
        restaurantId: restaurantObjectId,
        tableId: table._id,
        actorUserId: params.actorUserId,
        action: 'TABLE_DEACTIVATED',
        previousStatus,
        newStatus: 'INACTIVE',
        details: { reason: 'Preserved due to historical session/reservation records' },
      });

      return { mode: 'deactivated' as const, qrDeleted: false };
    }

    // Permanent delete also removes activity logs and invalidates/deletes the table's QR token
    await Promise.all([
      TableActivityLog.deleteMany(scopeByTenant(restaurantObjectId, { tableId: table._id })),
      Table.deleteOne(scopeByTenant(restaurantObjectId, { _id: table._id })),
    ]);

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'table.deleted',
      targetType: 'Table',
      targetId: table._id,
      metadata: {
        tableNumber: table.tableNumber,
        permanent: Boolean(params.permanent),
        qrDeleted: true,
        ipAddress: params.meta.ipAddress,
      },
    });

    return { mode: 'deleted' as const, qrDeleted: true };
  },

  async listActiveSessions(restaurantId: string) {
    const restaurantObjectId = new mongoose.Types.ObjectId(restaurantId);
    const sessions = await TableSession.find(
      scopeByTenant(restaurantObjectId, { status: 'ACTIVE' })
    )
      .populate<{ tableId: ITable | null }>('tableId', 'tableNumber displayName floor capacity')
      .sort({ openedAt: -1 });

    return sessions.map((s) => ({
      id: s._id.toString(),
      tableId: s.tableId ? s.tableId._id.toString() : null,
      tableNumber: s.tableId?.tableNumber ?? '—',
      tableDisplayName: s.tableId?.displayName ?? '—',
      floor: s.tableId?.floor ?? '—',
      guestCount: s.guestCount,
      guestName: s.guestName,
      notes: s.notes,
      openedAt: s.openedAt,
      expiresAt: s.expiresAt,
      status: s.status,
    }));
  },

  async openSession(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
    guestCount: number;
    guestName?: string;
    notes?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const [table, settings] = await Promise.all([
      Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId })),
      restaurantsService.getOrCreateSettings(params.restaurantId),
    ]);

    if (!table || !table.isActive || table.status === 'INACTIVE') {
      throw new AppError(
        'Cannot open a session on an inactive or missing table',
        HTTP_STATUS.BAD_REQUEST,
        'TABLE_UNAVAILABLE'
      );
    }

    const activeCount = await TableSession.countDocuments(
      scopeByTenant(restaurantObjectId, { tableId: table._id, status: 'ACTIVE' })
    );

    if (activeCount > 0 && !settings.dining.allowMultipleActiveSessions) {
      throw new AppError(
        'This table already has an active dining session',
        HTTP_STATUS.CONFLICT,
        'ACTIVE_SESSION_EXISTS'
      );
    }

    const expiresAt = new Date(
      Date.now() + settings.dining.sessionExpiryMinutes * 60 * 1000
    );

    const createdSession = await runInTransaction(async (session) => {
      const [ts] = await TableSession.create(
        [
          {
            restaurantId: restaurantObjectId,
            tableId: table._id,
            status: 'ACTIVE',
            guestCount: params.guestCount,
            guestName: params.guestName,
            notes: params.notes,
            openedBy: new mongoose.Types.ObjectId(params.actorUserId),
            openedAt: new Date(),
            expiresAt,
          },
        ],
        session ? { session } : undefined
      );

      const previousStatus = table.status;
      table.status = 'OCCUPIED';
      table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
      await table.save(session ? { session } : undefined);

      await recordTableActivity({
        restaurantId: restaurantObjectId,
        tableId: table._id,
        actorUserId: params.actorUserId,
        action: 'SESSION_OPENED',
        previousStatus,
        newStatus: 'OCCUPIED',
        details: { sessionId: ts._id.toString(), guestCount: params.guestCount },
      });

      return ts;
    });

    return createdSession;
  },

  async closeSession(params: {
    restaurantId: string;
    tableId: string;
    sessionId: string;
    actorUserId: string;
    notes?: string;
    forceOverride?: boolean;
    overrideReason?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');
    const sessionObjectId = assertValidObjectId(params.sessionId, 'session ID');

    const [table, tableSession, settings] = await Promise.all([
      Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId })),
      TableSession.findOne(
        scopeByTenant(restaurantObjectId, {
          _id: sessionObjectId,
          tableId: tableObjectId,
        })
      ),
      restaurantsService.getOrCreateSettings(params.restaurantId),
    ]);

    if (!table || !tableSession) {
      throw new AppError(
        'Table or dining session not found',
        HTTP_STATUS.NOT_FOUND,
        'SESSION_NOT_FOUND'
      );
    }

    if (tableSession.status !== 'ACTIVE') {
      throw new AppError(
        'This dining session is already closed',
        HTTP_STATUS.BAD_REQUEST,
        'SESSION_ALREADY_CLOSED'
      );
    }

    // Verify unresolved orders and unpaid bills before permitting closure
    const [unresolvedOrders, unpaidOrders, unpaidBills] = await Promise.all([
      Order.countDocuments({
        restaurantId: restaurantObjectId,
        tableSessionId: tableSession._id,
        status: { $in: ['RECEIVED', 'PREPARING', 'READY'] },
      }),
      Order.countDocuments({
        restaurantId: restaurantObjectId,
        tableSessionId: tableSession._id,
        status: { $ne: 'CANCELLED' },
        paymentStatus: { $ne: 'PAID' },
      }),
      Bill.countDocuments({
        restaurantId: restaurantObjectId,
        tableSessionId: tableSession._id,
        status: 'OPEN',
        paymentStatus: { $ne: 'PAID' },
      }),
    ]);

    if (unresolvedOrders > 0 && !params.forceOverride) {
      throw new AppError(
        `Cannot close dining session with ${unresolvedOrders} unresolved kitchen/serving order(s). Serve or cancel orders first, or supply an authorized override.`,
        HTTP_STATUS.CONFLICT,
        'SESSION_HAS_UNRESOLVED_ORDERS'
      );
    }

    if ((unpaidOrders > 0 || unpaidBills > 0) && !params.forceOverride) {
      throw new AppError(
        'Cannot close dining session while unpaid orders or open bills exist. Settle payment first or provide an authorized override.',
        HTTP_STATUS.CONFLICT,
        'SESSION_HAS_UNPAID_BILLS'
      );
    }

    const nextTableStatus: TableStatus = settings.dining.cleaningWorkflowEnabled
      ? 'CLEANING'
      : 'AVAILABLE';

    await runInTransaction(async (dbSession) => {
      tableSession.status = 'CLOSED';
      tableSession.closedAt = new Date();
      tableSession.closedBy = new mongoose.Types.ObjectId(params.actorUserId);
      if (params.notes) tableSession.notes = params.notes;
      await tableSession.save(dbSession ? { session: dbSession } : undefined);

      const remainingActive = await TableSession.countDocuments(
        scopeByTenant(restaurantObjectId, {
          tableId: table._id,
          status: 'ACTIVE',
          _id: { $ne: tableSession._id },
        })
      ).session(dbSession ?? null);

      const previousStatus = table.status;
      if (remainingActive === 0) {
        table.status = nextTableStatus;
        table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
        await table.save(dbSession ? { session: dbSession } : undefined);
      }

      await recordTableActivity({
        restaurantId: restaurantObjectId,
        tableId: table._id,
        actorUserId: params.actorUserId,
        action: params.forceOverride ? 'SESSION_FORCE_CLOSED' : 'SESSION_CLOSED',
        previousStatus,
        newStatus: table.status,
        details: {
          sessionId: tableSession._id.toString(),
          forceOverride: Boolean(params.forceOverride),
          overrideReason: params.overrideReason,
        },
      });
    });

    if (params.forceOverride) {
      await auditService.record({
        actorUserId: params.actorUserId,
        restaurantId: restaurantObjectId,
        action: 'table.session_force_closed',
        targetType: 'TableSession',
        targetId: tableSession._id,
        metadata: {
          tableNumber: table.tableNumber,
          unresolvedOrders,
          unpaidOrders,
          unpaidBills,
          overrideReason: params.overrideReason,
        },
      });
    }

    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.TABLE_SESSION_CLOSED, {
      tableId: table._id.toString(),
      tableNumber: table.tableNumber,
      sessionId: tableSession._id.toString(),
      tableStatus: table.status,
    });
    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.TABLE_STATUS, {
      tableId: table._id.toString(),
      tableNumber: table.tableNumber,
      status: table.status,
    });

    return { session: tableSession, tableStatus: table.status };
  },

  async markTableCleaned(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');
    const table = await Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId }));

    if (!table || !table.isActive) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    if (table.status !== 'CLEANING') {
      throw new AppError(
        `Only tables in CLEANING status can be marked cleaned (current: ${table.status})`,
        HTTP_STATUS.CONFLICT,
        'TABLE_NOT_CLEANING'
      );
    }

    const previousStatus = table.status;
    table.status = 'AVAILABLE';
    table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await table.save();

    await recordTableActivity({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      actorUserId: params.actorUserId,
      action: 'TABLE_CLEANED',
      previousStatus,
      newStatus: 'AVAILABLE',
    });

    realtimeService.emitToRestaurant(params.restaurantId, SOCKET_EVENTS.TABLE_STATUS, {
      tableId: table._id.toString(),
      tableNumber: table.tableNumber,
      status: 'AVAILABLE',
    });

    return table;
  },

  async listReservations(params: {
    restaurantId: string;
    page: number;
    limit: number;
    status?: string;
    tableId?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = {};
    if (params.status) filter.status = params.status;
    if (params.tableId) filter.tableId = assertValidObjectId(params.tableId, 'table ID');

    const scoped = scopeByTenant(restaurantObjectId, filter);
    const skip = (params.page - 1) * params.limit;

    const [items, total] = await Promise.all([
      Reservation.find(scoped)
        .populate<{ tableId: ITable | null }>('tableId', 'tableNumber displayName floor')
        .sort({ reservedFor: 1 })
        .skip(skip)
        .limit(params.limit),
      Reservation.countDocuments(scoped),
    ]);

    return {
      items: items.map((r) => ({
        id: r._id.toString(),
        tableId: r.tableId ? r.tableId._id.toString() : null,
        tableNumber: r.tableId?.tableNumber ?? '—',
        tableDisplayName: r.tableId?.displayName ?? '—',
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        customerEmail: r.customerEmail,
        partySize: r.partySize,
        reservedFor: r.reservedFor,
        durationMinutes: r.durationMinutes,
        status: r.status,
        notes: r.notes,
        createdAt: r.createdAt,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async createReservation(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    partySize: number;
    reservedFor: Date;
    durationMinutes: number;
    notes?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const [table, settings] = await Promise.all([
      Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId })),
      restaurantsService.getOrCreateSettings(params.restaurantId),
    ]);

    if (!settings.dining.reservationsEnabled) {
      throw new AppError(
        'Table reservations are currently disabled in Restaurant Settings',
        HTTP_STATUS.BAD_REQUEST,
        'RESERVATIONS_DISABLED'
      );
    }

    if (!table || !table.isActive) {
      throw new AppError('Table not found or inactive', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    if (params.partySize > table.capacity) {
      throw new AppError(
        `Party size (${params.partySize}) exceeds table capacity (${table.capacity})`,
        HTTP_STATUS.BAD_REQUEST,
        'EXCEEDS_TABLE_CAPACITY'
      );
    }

    const windowStart = new Date(
      params.reservedFor.getTime() - params.durationMinutes * 60 * 1000
    );
    const windowEnd = new Date(
      params.reservedFor.getTime() + params.durationMinutes * 60 * 1000
    );

    const overlap = await Reservation.findOne(
      scopeByTenant(restaurantObjectId, {
        tableId: table._id,
        status: { $in: ['PENDING', 'CONFIRMED', 'SEATED'] },
        reservedFor: { $gt: windowStart, $lt: windowEnd },
      })
    );

    if (overlap) {
      throw new AppError(
        'This table already has a reservation overlapping the selected time window',
        HTTP_STATUS.CONFLICT,
        'RESERVATION_CONFLICT'
      );
    }

    const reservation = await Reservation.create({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      customerEmail: params.customerEmail,
      partySize: params.partySize,
      reservedFor: params.reservedFor,
      durationMinutes: params.durationMinutes,
      status: 'CONFIRMED',
      notes: params.notes,
      createdBy: new mongoose.Types.ObjectId(params.actorUserId),
      updatedBy: new mongoose.Types.ObjectId(params.actorUserId),
    });

    const previousStatus = table.status;
    if (table.status === 'AVAILABLE') {
      table.status = 'RESERVED';
      await table.save();
    }

    await recordTableActivity({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      actorUserId: params.actorUserId,
      action: 'RESERVATION_CREATED',
      previousStatus,
      newStatus: table.status,
      details: {
        reservationId: reservation._id.toString(),
        customerName: reservation.customerName,
        partySize: reservation.partySize,
      },
    });

    return reservation;
  },

  async updateReservationStatus(params: {
    restaurantId: string;
    reservationId: string;
    actorUserId: string;
    status: 'PENDING' | 'CONFIRMED' | 'SEATED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const reservationObjectId = assertValidObjectId(params.reservationId, 'reservation ID');

    const reservation = await Reservation.findOne(
      scopeByTenant(restaurantObjectId, { _id: reservationObjectId })
    );
    if (!reservation) {
      throw new AppError(
        'Reservation not found',
        HTTP_STATUS.NOT_FOUND,
        'RESERVATION_NOT_FOUND'
      );
    }

    reservation.status = params.status;
    reservation.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await reservation.save();

    const table = await Table.findOne(
      scopeByTenant(restaurantObjectId, { _id: reservation.tableId })
    );
    if (table) {
      const previousStatus = table.status;
      if (params.status === 'SEATED') {
        table.status = 'OCCUPIED';
        await table.save();
      } else if (
        (params.status === 'CANCELLED' ||
          params.status === 'NO_SHOW' ||
          params.status === 'COMPLETED') &&
        table.status === 'RESERVED'
      ) {
        table.status = 'AVAILABLE';
        await table.save();
      }

      await recordTableActivity({
        restaurantId: restaurantObjectId,
        tableId: table._id,
        actorUserId: params.actorUserId,
        action: 'RESERVATION_UPDATED',
        previousStatus,
        newStatus: table.status,
        details: {
          reservationId: reservation._id.toString(),
          reservationStatus: params.status,
        },
      });
    }

    return reservation;
  },

  async getTableHistory(params: {
    restaurantId: string;
    tableId: string;
    page: number;
    limit: number;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const table = await Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId }));
    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    const scoped = scopeByTenant(restaurantObjectId, { tableId: table._id });
    const skip = (params.page - 1) * params.limit;

    const [items, total] = await Promise.all([
      TableActivityLog.find(scoped).sort({ timestamp: -1 }).skip(skip).limit(params.limit),
      TableActivityLog.countDocuments(scoped),
    ]);

    return {
      items,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async listTablesWithQr(params: {
    restaurantId: string;
    search?: string;
    floor?: string;
    sectionId?: string;
    requestOrigin?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { isActive: true };
    if (params.floor) filter.floor = params.floor;
    if (params.sectionId) {
      filter.sectionId = assertValidObjectId(params.sectionId, 'dining section ID');
    }
    if (params.search) {
      filter.$or = [
        { tableNumber: { $regex: params.search, $options: 'i' } },
        { displayName: { $regex: params.search, $options: 'i' } },
      ];
    }

    const [tables, sections, restaurant, settings] = await Promise.all([
      Table.find(scopeByTenant(restaurantObjectId, filter))
        .select('+qrTokenCiphertext')
        .sort({ floor: 1, tableNumber: 1 }),
      DiningSection.find(scopeByTenant(restaurantObjectId)),
      Restaurant.findById(restaurantObjectId),
      restaurantsService.getOrCreateSettings(params.restaurantId),
    ]);

    const sectionMap = new Map(sections.map((s) => [s._id.toString(), s]));
    const brandColor = restaurant?.branding?.primaryColor ?? '#111827';

    const items = await Promise.all(
      tables.map(async (table) => {
        const rawToken = table.qrTokenCiphertext
          ? qrService.decryptStoredToken(table.qrTokenCiphertext)
          : null;
        const targetUrl = rawToken
          ? qrService.buildPublicQrUrl(rawToken, settings.qr.customBaseUrl, params.requestOrigin)
          : null;
        const qrPngDataUrl = targetUrl
          ? await qrService.renderPngDataUrl(targetUrl, brandColor)
          : null;

        return {
          ...serializeTable(table, sectionMap),
          qrUrl: targetUrl,
          qrPngDataUrl,
        };
      })
    );

    return {
      items,
      branding: {
        restaurantName:
          settings.general.displayName || restaurant?.displayName || restaurant?.name || '',
        logo: restaurant?.logo,
        primaryColor: restaurant?.branding?.primaryColor ?? '#2563EB',
        secondaryColor: restaurant?.branding?.secondaryColor ?? '#8B5CF6',
        qrSettings: settings.qr,
      },
    };
  },

  async downloadTableQr(params: {
    restaurantId: string;
    tableId: string;
    format: 'png' | 'svg';
    requestOrigin?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const [table, restaurant, settings] = await Promise.all([
      Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId })).select(
        '+qrTokenCiphertext'
      ),
      Restaurant.findById(restaurantObjectId),
      restaurantsService.getOrCreateSettings(params.restaurantId),
    ]);

    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    if (!table.qrTokenCiphertext) {
      throw new AppError(
        'QR token needs regeneration before download',
        HTTP_STATUS.CONFLICT,
        'QR_TOKEN_REGENERATION_REQUIRED'
      );
    }

    const rawToken = qrService.decryptStoredToken(table.qrTokenCiphertext);
    const targetUrl = qrService.buildPublicQrUrl(
      rawToken,
      settings.qr.customBaseUrl,
      params.requestOrigin
    );
    const brandColor = restaurant?.branding?.primaryColor ?? '#111827';

    if (params.format === 'svg') {
      const svg = await qrService.renderSvgString(targetUrl, brandColor);
      return {
        contentType: 'image/svg+xml',
        filename: `table-${table.tableNumber}-qr-v${table.qrVersion}.svg`,
        data: svg,
      };
    }

    const buffer = await qrService.renderPngBuffer(targetUrl, brandColor);
    return {
      contentType: 'image/png',
      filename: `table-${table.tableNumber}-qr-v${table.qrVersion}.png`,
      data: buffer,
    };
  },

  async regenerateQrToken(params: {
    restaurantId: string;
    tableId: string;
    actorUserId: string;
    requestOrigin?: string;
    meta: RequestClientMeta;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const tableObjectId = assertValidObjectId(params.tableId, 'table ID');

    const [table, restaurant, settings] = await Promise.all([
      Table.findOne(scopeByTenant(restaurantObjectId, { _id: tableObjectId })),
      Restaurant.findById(restaurantObjectId),
      restaurantsService.getOrCreateSettings(params.restaurantId),
    ]);

    if (!table) {
      throw new AppError('Table not found', HTTP_STATUS.NOT_FOUND, 'TABLE_NOT_FOUND');
    }

    const previousVersion = table.qrVersion;
    const qr = qrService.issueQrCredentials();

    table.qrToken = qr.tokenHash;
    table.qrTokenCiphertext = qr.tokenCiphertext;
    table.qrVersion += 1;
    table.updatedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await table.save();

    await recordTableActivity({
      restaurantId: restaurantObjectId,
      tableId: table._id,
      actorUserId: params.actorUserId,
      action: 'QR_REGENERATED',
      details: { previousVersion, newVersion: table.qrVersion },
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'table.qr_regenerated',
      targetType: 'Table',
      targetId: table._id,
      metadata: {
        tableNumber: table.tableNumber,
        qrVersion: table.qrVersion,
        ipAddress: params.meta.ipAddress,
      },
    });

    const targetUrl = qrService.buildPublicQrUrl(
      qr.rawToken,
      settings.qr.customBaseUrl,
      params.requestOrigin
    );
    const qrPngDataUrl = await qrService.renderPngDataUrl(
      targetUrl,
      restaurant?.branding?.primaryColor ?? '#111827'
    );

    return {
      id: table._id.toString(),
      tableNumber: table.tableNumber,
      qrVersion: table.qrVersion,
      qrUrl: targetUrl,
      qrPngDataUrl,
    };
  },
};
