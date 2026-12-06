import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { KitchenPriority, Order } from '../../models/order.model';
import { auditService } from '../../services/audit.service';
import { realtimeService } from '../../services/realtime.service';
import { subscriptionService } from '../../services/subscription.service';
import { AppError } from '../../utils/AppError';
import { assertValidObjectId } from '../../utils/sanitize';
import { ordersService, serializeStaffOrder } from '../orders/orders.service';

export const kitchenService = {
  async listActiveKitchenOrders(restaurantId: string) {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const orders = await Order.find({
      restaurantId: restObjectId,
      status: { $in: ['RECEIVED', 'PREPARING', 'READY'] },
    })
      .sort({ createdAt: 1 })
      .limit(150)
      .exec();

    const mapped = orders.map(serializeStaffOrder);
    const colNew = mapped.filter((o) => o.status === 'RECEIVED');
    const colPreparing = mapped.filter((o) => o.status === 'PREPARING');
    const colReady = mapped.filter((o) => o.status === 'READY');
    return {
      serverTime: new Date().toISOString(),
      columns: {
        NEW: colNew,
        PREPARING: colPreparing,
        READY: colReady,
      },
      counts: {
        NEW: colNew.length,
        PREPARING: colPreparing.length,
        READY: colReady.length,
        delayed: mapped.filter((o) => o.kitchen.isDelayed).length,
        urgent: mapped.filter((o) => o.kitchen.priority === 'URGENT').length,
      },
      orders: mapped,
    };
  },

  async acceptOrder(params: { restaurantId: string; orderId: string; actorUserId: string }) {
    assertValidObjectId(params.orderId, 'orderId');
    await subscriptionService.assertSubscriptionAccess(params.restaurantId);
    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(params.orderId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    }).exec();

    if (!order) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    if (order.status !== 'RECEIVED') {
      throw new AppError(
        `Only RECEIVED orders can be accepted (current status: ${order.status})`,
        HTTP_STATUS.CONFLICT,
        'INVALID_ORDER_TRANSITION'
      );
    }

    order.kitchen = order.kitchen ?? { priority: 'NORMAL', isDelayed: false };
    order.kitchen.acceptedAt = order.kitchen.acceptedAt ?? new Date();
    order.kitchen.acceptedBy = new mongoose.Types.ObjectId(params.actorUserId);
    await order.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: order.restaurantId,
      action: 'kitchen.order_accepted',
      targetType: 'Order',
      targetId: order._id,
      metadata: { orderNumber: order.orderNumber },
    });

    const serialized = serializeStaffOrder(order);
    const restIdStr = order.restaurantId.toString();
    realtimeService.emitToRestaurant(restIdStr, SOCKET_EVENTS.ORDER_ACCEPTED_CONTRACT, {
      order: serialized,
    });
    realtimeService.emitToKitchen(restIdStr, SOCKET_EVENTS.ORDER_ACCEPTED_CONTRACT, {
      order: serialized,
    });

    return serialized;
  },

  async startPreparation(params: {
    restaurantId: string;
    orderId: string;
    actorUserId: string;
  }) {
    await subscriptionService.assertSubscriptionAccess(params.restaurantId);
    return ordersService.transitionOrderStatus({
      restaurantId: params.restaurantId,
      orderId: params.orderId,
      status: 'PREPARING',
      actorUserId: params.actorUserId,
      note: 'Kitchen started preparation',
    });
  },

  async markReady(params: { restaurantId: string; orderId: string; actorUserId: string }) {
    await subscriptionService.assertSubscriptionAccess(params.restaurantId);
    return ordersService.transitionOrderStatus({
      restaurantId: params.restaurantId,
      orderId: params.orderId,
      status: 'READY',
      actorUserId: params.actorUserId,
      note: 'Order marked ready in kitchen',
    });
  },

  async markDelayed(params: {
    restaurantId: string;
    orderId: string;
    actorUserId: string;
    isDelayed: boolean;
    delayMinutes?: number;
    delayReason?: string;
  }) {
    assertValidObjectId(params.orderId, 'orderId');
    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(params.orderId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    }).exec();

    if (!order) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    if (order.status === 'SERVED' || order.status === 'CANCELLED') {
      throw new AppError(
        'Cannot flag a completed or cancelled order as delayed',
        HTTP_STATUS.CONFLICT,
        'INVALID_ORDER_STATE'
      );
    }

    order.kitchen = order.kitchen ?? { priority: 'NORMAL', isDelayed: false };
    order.kitchen.isDelayed = params.isDelayed;
    order.kitchen.delayMinutes = params.isDelayed ? params.delayMinutes : undefined;
    order.kitchen.delayReason = params.isDelayed ? params.delayReason : undefined;
    await order.save();

    const serialized = serializeStaffOrder(order);
    realtimeService.emitToKitchen(params.restaurantId, SOCKET_EVENTS.ORDER_STATUS_UPDATED_CONTRACT, {
      order: serialized,
    });
    realtimeService.emitToRestaurant(
      params.restaurantId,
      SOCKET_EVENTS.ORDER_STATUS_UPDATED_CONTRACT,
      { order: serialized }
    );

    return serialized;
  },

  async setPriority(params: {
    restaurantId: string;
    orderId: string;
    actorUserId: string;
    priority: KitchenPriority;
  }) {
    assertValidObjectId(params.orderId, 'orderId');
    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(params.orderId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    }).exec();

    if (!order) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    order.kitchen = order.kitchen ?? { priority: 'NORMAL', isDelayed: false };
    order.kitchen.priority = params.priority;
    await order.save();

    const serialized = serializeStaffOrder(order);
    realtimeService.emitToKitchen(params.restaurantId, SOCKET_EVENTS.ORDER_STATUS_UPDATED_CONTRACT, {
      order: serialized,
    });

    return serialized;
  },

  async updateInternalNotes(params: {
    restaurantId: string;
    orderId: string;
    internalNotes: string;
  }) {
    assertValidObjectId(params.orderId, 'orderId');
    const order = await Order.findOne({
      _id: new mongoose.Types.ObjectId(params.orderId),
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    }).exec();

    if (!order) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    order.kitchen = order.kitchen ?? { priority: 'NORMAL', isDelayed: false };
    order.kitchen.internalNotes = params.internalNotes;
    await order.save();

    return serializeStaffOrder(order);
  },
};
