import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus';
import { USER_ROLES } from '../constants/roles';
import { AddonGroup } from '../models/addonGroup.model';
import { AddonOption } from '../models/addonOption.model';
import { Bill } from '../models/bill.model';
import { BillCounter } from '../models/billCounter.model';
import { DeletionRequest, IDeletionRequest } from '../models/deletionRequest.model';
import { DiningSection } from '../models/diningSection.model';
import { EmailVerificationToken } from '../models/emailVerificationToken.model';
import { MenuCategory } from '../models/menuCategory.model';
import { MenuImage } from '../models/menuImage.model';
import { MenuItem } from '../models/menuItem.model';
import { MenuSettings } from '../models/menuSettings.model';
import { Notification } from '../models/notification.model';
import { Order } from '../models/order.model';
import { OrderCounter } from '../models/orderCounter.model';
import { PasswordResetToken } from '../models/passwordResetToken.model';
import { Payment } from '../models/payment.model';
import { RefreshSession } from '../models/refreshSession.model';
import { Reservation } from '../models/reservation.model';
import { Restaurant } from '../models/restaurant.model';
import { RestaurantInvitation } from '../models/restaurantInvitation.model';
import { RestaurantMembership } from '../models/restaurantMembership.model';
import { RestaurantSettings } from '../models/restaurantSettings.model';
import { Review } from '../models/review.model';
import { ServiceRequest } from '../models/serviceRequest.model';
import { StaffTask } from '../models/staffTask.model';
import { Subscription } from '../models/subscription.model';
import { SubscriptionPayment } from '../models/subscriptionPayment.model';
import { Table } from '../models/table.model';
import { TableActivityLog } from '../models/tableActivityLog.model';
import { TableSession } from '../models/tableSession.model';
import { User } from '../models/user.model';
import { WebhookEvent } from '../models/webhookEvent.model';
import { WiFiSettings } from '../models/wifiSettings.model';
import { notificationsService } from '../modules/notifications/notifications.service';
import { AppError } from '../utils/AppError';
import { assertValidObjectId } from '../utils/sanitize';
import { runInTransaction } from '../utils/transaction';
import { auditService } from './audit.service';
import { menuCacheService } from './menuCache.service';

function serializeDeletionRequest(doc: IDeletionRequest) {
  return {
    id: doc._id.toString(),
    restaurantId: doc.restaurantId.toString(),
    restaurantName: doc.restaurantName,
    restaurantSlug: doc.restaurantSlug,
    ownerId: doc.ownerId.toString(),
    ownerName: doc.ownerName,
    ownerEmail: doc.ownerEmail,
    requestedBy: doc.requestedBy.toString(),
    reason: doc.reason ?? null,
    status: doc.status,
    reviewedBy: doc.reviewedBy?.toString() ?? null,
    reviewedAt: doc.reviewedAt ?? null,
    adminNote: doc.adminNote ?? null,
    deletionSummary: doc.deletionSummary ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export const accountDeletionService = {
  async getLatestRequestForRestaurant(restaurantId: string) {
    const restObjectId = new mongoose.Types.ObjectId(restaurantId);
    const latest = await DeletionRequest.findOne({ restaurantId: restObjectId })
      .sort({ createdAt: -1 })
      .exec();
    return latest ? serializeDeletionRequest(latest) : null;
  },

  async submitDeletionRequest(params: {
    restaurantId: string;
    actorUserId: string;
    actorRole: string;
    reason?: string;
    confirmText: string;
  }) {
    if (params.confirmText.trim().toUpperCase() !== 'DELETE') {
      throw new AppError(
        'Please type DELETE to confirm your account and data deletion request.',
        HTTP_STATUS.BAD_REQUEST,
        'CONFIRMATION_REQUIRED'
      );
    }

    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const restaurant = await Restaurant.findById(restObjectId).lean();
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const isOwnerUser =
      restaurant.ownerId.toString() === params.actorUserId ||
      params.actorRole === USER_ROLES.OWNER;
    if (!isOwnerUser) {
      throw new AppError(
        'Only the restaurant owner can submit an account and data deletion request.',
        HTTP_STATUS.FORBIDDEN,
        'OWNER_ONLY_ACTION'
      );
    }

    const existingPending = await DeletionRequest.findOne({
      restaurantId: restObjectId,
      status: 'PENDING',
    }).exec();

    if (existingPending) {
      throw new AppError(
        'A deletion request for this restaurant is already pending admin approval.',
        HTTP_STATUS.CONFLICT,
        'DELETION_REQUEST_ALREADY_PENDING'
      );
    }

    const owner = await User.findById(restaurant.ownerId).select('name email').lean();
    const doc = await DeletionRequest.create({
      restaurantId: restObjectId,
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      ownerId: restaurant.ownerId,
      ownerName: owner?.name || 'Restaurant Owner',
      ownerEmail: owner?.email || restaurant.email,
      requestedBy: new mongoose.Types.ObjectId(params.actorUserId),
      reason: params.reason?.trim() || undefined,
      status: 'PENDING',
    });

    await notificationsService.create({
      restaurantId: params.restaurantId,
      targetRoles: ['SUPER_ADMIN', 'OWNER'],
      type: 'ACCOUNT_DELETION_REQUESTED',
      title: 'Account & Data Deletion Requested',
      message: `Owner ${doc.ownerName} (${doc.ownerEmail}) requested permanent deletion of restaurant "${doc.restaurantName}" and all associated data.`,
      targetType: 'DeletionRequest',
      targetId: doc._id.toString(),
      deduplicationKey: `del-req:${doc._id.toString()}`,
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjectId,
      action: 'restaurant.deletion_requested',
      targetType: 'DeletionRequest',
      targetId: doc._id,
      metadata: {
        restaurantName: restaurant.name,
        reason: doc.reason,
      },
    });

    return serializeDeletionRequest(doc);
  },

  async cancelPendingDeletionRequest(params: {
    restaurantId: string;
    actorUserId: string;
  }) {
    const restObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const pending = await DeletionRequest.findOne({
      restaurantId: restObjectId,
      status: 'PENDING',
    }).exec();

    if (!pending) {
      throw new AppError(
        'No pending deletion request found for this restaurant.',
        HTTP_STATUS.NOT_FOUND,
        'DELETION_REQUEST_NOT_FOUND'
      );
    }

    pending.status = 'CANCELLED';
    await pending.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjectId,
      action: 'restaurant.deletion_request_cancelled',
      targetType: 'DeletionRequest',
      targetId: pending._id,
    });

    return serializeDeletionRequest(pending);
  },

  async listDeletionRequestsForAdmin(status?: string) {
    const filter: Record<string, unknown> = {};
    if (status && status !== 'ALL') {
      filter.status = status;
    }

    const items = await DeletionRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .exec();

    return items.map(serializeDeletionRequest);
  },

  async reviewDeletionRequestByAdmin(params: {
    requestId: string;
    actorUserId: string;
    decision: 'APPROVE' | 'REJECT';
    note?: string;
  }) {
    const reqObjId = assertValidObjectId(params.requestId, 'deletion request ID');
    const deletionReq = await DeletionRequest.findById(reqObjId).exec();

    if (!deletionReq) {
      throw new AppError(
        'Deletion request not found.',
        HTTP_STATUS.NOT_FOUND,
        'DELETION_REQUEST_NOT_FOUND'
      );
    }

    if (deletionReq.status !== 'PENDING') {
      throw new AppError(
        `Deletion request has already been ${deletionReq.status.toLowerCase()}.`,
        HTTP_STATUS.CONFLICT,
        'DELETION_REQUEST_ALREADY_REVIEWED'
      );
    }

    if (params.decision === 'REJECT') {
      deletionReq.status = 'REJECTED';
      deletionReq.reviewedBy = new mongoose.Types.ObjectId(params.actorUserId);
      deletionReq.reviewedAt = new Date();
      deletionReq.adminNote = params.note?.trim() || 'Request declined by platform administrator';
      await deletionReq.save();

      await notificationsService.create({
        restaurantId: deletionReq.restaurantId.toString(),
        targetRoles: ['OWNER'],
        type: 'ACCOUNT_DELETION_REJECTED',
        title: 'Deletion Request Declined',
        message: `Your account and data deletion request was declined.${deletionReq.adminNote ? ` Note: ${deletionReq.adminNote}` : ''}`,
        targetType: 'DeletionRequest',
        targetId: deletionReq._id.toString(),
        deduplicationKey: `del-rej:${deletionReq._id.toString()}`,
      });

      await auditService.record({
        actorUserId: params.actorUserId,
        restaurantId: deletionReq.restaurantId,
        action: 'admin.restaurant_deletion_rejected',
        targetType: 'DeletionRequest',
        targetId: deletionReq._id,
        metadata: {
          adminNote: deletionReq.adminNote,
        },
      });

      return serializeDeletionRequest(deletionReq);
    }

    // APPROVE -> permanent cascade deletion of restaurant, tenant data, and unlinked owner/staff user accounts
    const restObjId = deletionReq.restaurantId;
    const deletionSummary = await runInTransaction(async (dbSession) => {
      const memberships = await RestaurantMembership.find({ restaurantId: restObjId })
        .select('userId')
        .session(dbSession)
        .lean();
      const memberUserIds = Array.from(
        new Set([
          deletionReq.ownerId.toString(),
          ...memberships.map((m) => m.userId.toString()),
        ])
      ).map((id) => new mongoose.Types.ObjectId(id));

      const deleteOps: Array<[string, Promise<{ deletedCount?: number }>]> = [
        ['orders', Order.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['orderCounters', OrderCounter.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['bills', Bill.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['billCounters', BillCounter.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['payments', Payment.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['tableSessions', TableSession.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['reservations', Reservation.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['tableActivityLogs', TableActivityLog.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['tables', Table.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['diningSections', DiningSection.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['menuItems', MenuItem.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['menuCategories', MenuCategory.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['addonOptions', AddonOption.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['addonGroups', AddonGroup.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['menuSettings', MenuSettings.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['menuImages', MenuImage.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['restaurantSettings', RestaurantSettings.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['serviceRequests', ServiceRequest.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['staffTasks', StaffTask.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['reviews', Review.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['notifications', Notification.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['wifiSettings', WiFiSettings.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['subscriptions', Subscription.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['subscriptionPayments', SubscriptionPayment.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['webhookEvents', WebhookEvent.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['invitations', RestaurantInvitation.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['memberships', RestaurantMembership.deleteMany({ restaurantId: restObjId }).session(dbSession)],
        ['refreshSessionsByRestaurant', RefreshSession.deleteMany({ activeRestaurantId: restObjId }).session(dbSession)],
        ['restaurants', Restaurant.deleteOne({ _id: restObjId }).session(dbSession)],
      ];

      const counts: Record<string, number> = {};
      for (const [key, promise] of deleteOps) {
        const res = await promise;
        counts[key] = res.deletedCount ?? 0;
      }

      // Delete any member/owner user account (not SUPER_ADMIN) that has no remaining restaurants or memberships
      let deletedUsersCount = 0;
      for (const candidateUserId of memberUserIds) {
        const userDoc = await User.findById(candidateUserId).session(dbSession).lean();
        if (!userDoc || userDoc.isSuperAdmin) {
          continue;
        }
        const [otherMembershipCount, otherRestaurantCount] = await Promise.all([
          RestaurantMembership.countDocuments({ userId: candidateUserId }).session(dbSession),
          Restaurant.countDocuments({ ownerId: candidateUserId }).session(dbSession),
        ]);
        if (otherMembershipCount === 0 && otherRestaurantCount === 0) {
          await Promise.all([
            RefreshSession.deleteMany({ userId: candidateUserId }).session(dbSession),
            EmailVerificationToken.deleteMany({ userId: candidateUserId }).session(dbSession),
            PasswordResetToken.deleteMany({ userId: candidateUserId }).session(dbSession),
            User.deleteOne({ _id: candidateUserId }).session(dbSession),
          ]);
          deletedUsersCount += 1;
        }
      }
      counts.users = deletedUsersCount;

      deletionReq.status = 'APPROVED';
      deletionReq.reviewedBy = new mongoose.Types.ObjectId(params.actorUserId);
      deletionReq.reviewedAt = new Date();
      deletionReq.adminNote = params.note?.trim() || 'Approved and permanently deleted by administrator';
      deletionReq.deletionSummary = counts;
      await deletionReq.save({ session: dbSession });

      return counts;
    });

    menuCacheService.invalidateRestaurant(restObjId.toString());

    await auditService.record({
      actorUserId: params.actorUserId,
      action: 'admin.restaurant_deletion_approved',
      targetType: 'DeletionRequest',
      targetId: deletionReq._id,
      metadata: {
        deletedRestaurantId: restObjId.toString(),
        deletedRestaurantName: deletionReq.restaurantName,
        deletedOwnerEmail: deletionReq.ownerEmail,
        deletionSummary,
        adminNote: deletionReq.adminNote,
      },
    });

    return serializeDeletionRequest(deletionReq);
  },
};
