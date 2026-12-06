import mongoose from 'mongoose';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { Notification } from '../../models/notification.model';
import { realtimeService } from '../../services/realtime.service';
import { assertValidObjectId } from '../../utils/sanitize';

export const notificationsService = {
  async create(params: {
    restaurantId: string | mongoose.Types.ObjectId;
    targetRoles?: string[];
    type: string;
    title: string;
    message: string;
    targetType?: string;
    targetId?: string;
    deduplicationKey?: string;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(String(params.restaurantId));

    if (params.deduplicationKey) {
      const existing = await Notification.findOne({
        deduplicationKey: params.deduplicationKey,
      }).lean();
      if (existing) {
        return existing;
      }
    }

    let doc;
    try {
      doc = await Notification.create({
        restaurantId: restObjectId,
        targetRoles: params.targetRoles ?? ['OWNER', 'MANAGER'],
        type: params.type,
        title: params.title,
        message: params.message,
        targetType: params.targetType,
        targetId: params.targetId,
        ...(params.deduplicationKey ? { deduplicationKey: params.deduplicationKey } : {}),
      });
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000 && params.deduplicationKey) {
        return Notification.findOne({ deduplicationKey: params.deduplicationKey }).lean();
      }
      throw err;
    }

    realtimeService.emitToRestaurant(restObjectId.toString(), SOCKET_EVENTS.NOTIFICATION_CREATED, {
      notification: {
        id: doc._id.toString(),
        type: doc.type,
        title: doc.title,
        message: doc.message,
        targetType: doc.targetType,
        targetId: doc.targetId,
        isRead: doc.isRead,
        createdAt: doc.createdAt,
      },
    });

    return doc;
  },

  async list(restaurantId: string, unreadOnly = false) {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjectId };
    if (unreadOnly) filter.isRead = false;

    const [items, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ restaurantId: restObjectId, isRead: false }),
    ]);

    return {
      items: items.map((n) => ({
        id: n._id.toString(),
        type: n.type,
        title: n.title,
        message: n.message,
        targetType: n.targetType,
        targetId: n.targetId,
        isRead: n.isRead,
        readAt: n.readAt,
        createdAt: n.createdAt,
      })),
      unreadCount,
    };
  },

  async markRead(restaurantId: string, notificationId: string) {
    assertValidObjectId(notificationId, 'notificationId');
    await Notification.updateOne(
      {
        _id: new mongoose.Types.ObjectId(notificationId),
        restaurantId: new mongoose.Types.ObjectId(restaurantId),
      },
      { $set: { isRead: true, readAt: new Date() } }
    );
  },

  async markAllRead(restaurantId: string) {
    await Notification.updateMany(
      { restaurantId: new mongoose.Types.ObjectId(restaurantId), isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
  },
};
