import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import {
  IServiceRequest,
  ServiceRequest,
  ServiceRequestStatus,
  ServiceRequestType,
} from '../../models/serviceRequest.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { User } from '../../models/user.model';
import { realtimeService } from '../../services/realtime.service';
import { notificationsService } from '../notifications/notifications.service';
import { AppError } from '../../utils/AppError';
import { resolvePublicQrTableAndSession } from '../../utils/publicQrContext';
import { assertValidObjectId } from '../../utils/sanitize';

const DUPLICATE_COOLDOWN_MS = 2 * 60 * 1000;

function serializeServiceRequest(doc: IServiceRequest) {
  return {
    id: doc._id.toString(),
    restaurantId: doc.restaurantId.toString(),
    tableId: doc.tableId.toString(),
    tableNumber: doc.tableNumberSnapshot,
    tableSessionId: doc.tableSessionId.toString(),
    requestType: doc.requestType,
    description: doc.description ?? null,
    status: doc.status,
    assignedToUserId: doc.assignedToUserId ? doc.assignedToUserId.toString() : null,
    assignedToName: doc.assignedToName ?? null,
    acceptedAt: doc.acceptedAt ?? null,
    inProgressAt: doc.inProgressAt ?? null,
    completedAt: doc.completedAt ?? null,
    cancelledAt: doc.cancelledAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const serviceRequestsService = {
  async createPublicRequest(params: {
    slug: string;
    qrToken: string;
    requestType: ServiceRequestType;
    description?: string;
  }) {
    const { restaurant, table, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: true,
    });

    const cooldownCutoff = new Date(Date.now() - DUPLICATE_COOLDOWN_MS);
    const existingOpen = await ServiceRequest.findOne({
      restaurantId: restaurant._id,
      tableSessionId: session!._id,
      requestType: params.requestType,
      status: { $in: ['PENDING', 'ACCEPTED', 'IN_PROGRESS'] },
      createdAt: { $gte: cooldownCutoff },
    }).lean();

    if (existingOpen) {
      throw new AppError(
        `A "${params.requestType}" request for this table is already active. Please wait a moment for staff response.`,
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_ACTIVE_SERVICE_REQUEST'
      );
    }

    const request = await ServiceRequest.create({
      restaurantId: restaurant._id,
      tableId: table._id,
      tableNumberSnapshot: table.tableNumber,
      tableSessionId: session!._id,
      requestType: params.requestType,
      description: params.description,
      status: 'PENDING',
    });

    const serialized = serializeServiceRequest(request);
    const restIdStr = restaurant._id.toString();

    realtimeService.emitToWaiters(restIdStr, SOCKET_EVENTS.SERVICE_REQUEST_CREATED, serialized);
    realtimeService.emitToRestaurant(restIdStr, SOCKET_EVENTS.SERVICE_REQUEST_CREATED, serialized);
    realtimeService.emitToTable(
      restIdStr,
      table._id.toString(),
      SOCKET_EVENTS.SERVICE_REQUEST_CREATED,
      serialized
    );

    await notificationsService.create({
      restaurantId: restIdStr,
      targetRoles: ['WAITER', 'MANAGER', 'OWNER'],
      type: 'SERVICE_REQUEST_CREATED',
      title: `Table ${table.tableNumber}: ${params.requestType.replace(/_/g, ' ')}`,
      message: params.description
        ? `Table ${table.tableNumber} requested assistance: ${params.description}`
        : `Table ${table.tableNumber} sent a ${params.requestType.replace(/_/g, ' ').toLowerCase()} request.`,
      targetType: 'ServiceRequest',
      targetId: request._id.toString(),
    });

    return serialized;
  },

  async listPublicRequestsByQr(params: { slug: string; qrToken: string }) {
    const { restaurant, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: false,
    });

    if (!session) {
      return [];
    }

    const items = await ServiceRequest.find({
      restaurantId: restaurant._id,
      tableSessionId: session._id,
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .exec();

    return items.map(serializeServiceRequest);
  },

  async listRequests(params: {
    restaurantId: string;
    status?: ServiceRequestStatus;
    requestType?: ServiceRequestType;
    tableId?: string;
    page: number;
    limit: number;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjectId };
    if (params.status) filter.status = params.status;
    if (params.requestType) filter.requestType = params.requestType;
    if (params.tableId) {
      assertValidObjectId(params.tableId, 'tableId');
      filter.tableId = new mongoose.Types.ObjectId(params.tableId);
    }

    const skip = (params.page - 1) * params.limit;
    const [items, total, pendingCount, activeCount] = await Promise.all([
      ServiceRequest.find(filter)
        .sort({ status: 1, createdAt: -1 })
        .skip(skip)
        .limit(params.limit)
        .exec(),
      ServiceRequest.countDocuments(filter),
      ServiceRequest.countDocuments({ restaurantId: restObjectId, status: 'PENDING' }),
      ServiceRequest.countDocuments({
        restaurantId: restObjectId,
        status: { $in: ['ACCEPTED', 'IN_PROGRESS'] },
      }),
    ]);

    return {
      items: items.map(serializeServiceRequest),
      stats: {
        pendingCount,
        activeCount,
      },
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async acceptRequest(params: {
    restaurantId: string;
    requestId: string;
    actorUserId: string;
    actorName?: string;
    assignedToUserId?: string;
  }) {
    const reqObjId = assertValidObjectId(params.requestId, 'requestId');
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);

    const request = await ServiceRequest.findOne({ _id: reqObjId, restaurantId: restObjId }).exec();
    if (!request) {
      throw new AppError(
        'Service request not found in this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'SERVICE_REQUEST_NOT_FOUND'
      );
    }

    if (!['PENDING', 'ACCEPTED'].includes(request.status)) {
      throw new AppError(
        `Cannot accept service request in ${request.status} state`,
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_SERVICE_REQUEST_TRANSITION'
      );
    }

    let assigneeId = new mongoose.Types.ObjectId(params.actorUserId);
    let assigneeName = params.actorName || 'Staff Member';

    if (params.assignedToUserId) {
      const targetUserId = assertValidObjectId(params.assignedToUserId, 'assignedToUserId');
      const [membership, user] = await Promise.all([
        RestaurantMembership.findOne({
          restaurantId: restObjId,
          userId: targetUserId,
          status: 'ACTIVE',
        }).lean(),
        User.findById(targetUserId).select('name').lean(),
      ]);

      if (!membership || !user) {
        throw new AppError(
          'Assigned staff member is not active in this restaurant',
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_ASSIGNED_STAFF'
        );
      }

      assigneeId = targetUserId;
      assigneeName = user.name;
    }

    request.status = 'ACCEPTED';
    request.assignedToUserId = assigneeId;
    request.assignedToName = assigneeName;
    request.acceptedAt = request.acceptedAt ?? new Date();
    await request.save();

    const serialized = serializeServiceRequest(request);
    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.SERVICE_REQUEST_ACCEPTED,
      serialized
    );
    realtimeService.emitToTable(
      params.restaurantId,
      request.tableId.toString(),
      SOCKET_EVENTS.SERVICE_REQUEST_ACCEPTED,
      serialized
    );

    return serialized;
  },

  async startProgress(params: {
    restaurantId: string;
    requestId: string;
    actorUserId: string;
    actorName?: string;
  }) {
    const reqObjId = assertValidObjectId(params.requestId, 'requestId');
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);

    const request = await ServiceRequest.findOne({ _id: reqObjId, restaurantId: restObjId }).exec();
    if (!request) {
      throw new AppError(
        'Service request not found in this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'SERVICE_REQUEST_NOT_FOUND'
      );
    }

    if (!['PENDING', 'ACCEPTED'].includes(request.status)) {
      throw new AppError(
        `Cannot start progress from ${request.status} state`,
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_SERVICE_REQUEST_TRANSITION'
      );
    }

    if (!request.assignedToUserId) {
      request.assignedToUserId = new mongoose.Types.ObjectId(params.actorUserId);
      request.assignedToName = params.actorName || 'Staff Member';
      request.acceptedAt = new Date();
    }
    request.status = 'IN_PROGRESS';
    request.inProgressAt = new Date();
    await request.save();

    const serialized = serializeServiceRequest(request);
    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.SERVICE_REQUEST_UPDATED,
      serialized
    );
    realtimeService.emitToTable(
      params.restaurantId,
      request.tableId.toString(),
      SOCKET_EVENTS.SERVICE_REQUEST_UPDATED,
      serialized
    );

    return serialized;
  },

  async completeRequest(params: {
    restaurantId: string;
    requestId: string;
    actorUserId: string;
    actorName?: string;
  }) {
    const reqObjId = assertValidObjectId(params.requestId, 'requestId');
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);

    const request = await ServiceRequest.findOne({ _id: reqObjId, restaurantId: restObjId }).exec();
    if (!request) {
      throw new AppError(
        'Service request not found in this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'SERVICE_REQUEST_NOT_FOUND'
      );
    }

    if (request.status === 'COMPLETED' || request.status === 'CANCELLED') {
      throw new AppError(
        `Service request is already ${request.status}`,
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_SERVICE_REQUEST_TRANSITION'
      );
    }

    if (!request.assignedToUserId) {
      request.assignedToUserId = new mongoose.Types.ObjectId(params.actorUserId);
      request.assignedToName = params.actorName || 'Staff Member';
    }
    request.status = 'COMPLETED';
    request.completedAt = new Date();
    await request.save();

    const serialized = serializeServiceRequest(request);
    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.SERVICE_REQUEST_COMPLETED,
      serialized
    );
    realtimeService.emitToTable(
      params.restaurantId,
      request.tableId.toString(),
      SOCKET_EVENTS.SERVICE_REQUEST_COMPLETED,
      serialized
    );

    return serialized;
  },
};
