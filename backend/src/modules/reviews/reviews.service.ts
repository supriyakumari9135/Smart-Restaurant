import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { MenuItem } from '../../models/menuItem.model';
import { Order } from '../../models/order.model';
import { Restaurant } from '../../models/restaurant.model';
import { IReview, Review } from '../../models/review.model';
import { auditService } from '../../services/audit.service';
import { menuCacheService } from '../../services/menuCache.service';
import { AppError } from '../../utils/AppError';
import { hashToken, timingSafeEqualHex } from '../../utils/crypto';
import { resolvePublicQrTableAndSession } from '../../utils/publicQrContext';
import { assertValidObjectId } from '../../utils/sanitize';
import { notificationsService } from '../notifications/notifications.service';

async function applyMenuItemRatings(
  restaurantId: mongoose.Types.ObjectId,
  itemRatings: { menuItemId: string; rating: number }[]
) {
  if (!itemRatings.length) return;

  const uniqueRatings = new Map<string, number>();
  for (const entry of itemRatings) {
    if (mongoose.Types.ObjectId.isValid(entry.menuItemId)) {
      uniqueRatings.set(entry.menuItemId, entry.rating);
    }
  }

  for (const [menuItemId, rating] of uniqueRatings.entries()) {
    const item = await MenuItem.findOne({
      _id: new mongoose.Types.ObjectId(menuItemId),
      restaurantId,
    });
    if (!item) continue;
    const oldCount = item.ratingCount ?? 0;
    const oldAvg = item.averageRating ?? 0;
    const newCount = oldCount + 1;
    const newAvg = Number(((oldAvg * oldCount + rating) / newCount).toFixed(2));
    item.ratingCount = newCount;
    item.averageRating = newAvg;
    await item.save();
  }

  menuCacheService.invalidateRestaurant(restaurantId.toString());
}

function serializeReview(doc: IReview) {
  return {
    id: doc._id.toString(),
    restaurantId: doc.restaurantId.toString(),
    tableId: doc.tableId.toString(),
    tableNumber: doc.tableNumberSnapshot,
    tableSessionId: doc.tableSessionId.toString(),
    orderId: doc.orderId ? doc.orderId.toString() : null,
    customerName: doc.customerName ?? 'Guest',
    overallRating: doc.overallRating,
    foodRating: doc.foodRating ?? null,
    serviceRating: doc.serviceRating ?? null,
    cleanlinessRating: doc.cleanlinessRating ?? null,
    ambienceRating: doc.ambienceRating ?? null,
    comment: doc.comment ?? null,
    ownerResponse: doc.ownerResponse
      ? {
          text: doc.ownerResponse.text,
          respondedAt: doc.ownerResponse.respondedAt,
        }
      : null,
    createdAt: doc.createdAt,
  };
}

export const reviewsService = {
  async createPublicReview(params: {
    slug: string;
    qrToken: string;
    customerName?: string;
    overallRating: number;
    foodRating?: number;
    serviceRating?: number;
    cleanlinessRating?: number;
    ambienceRating?: number;
    comment?: string;
    itemRatings?: { menuItemId: string; rating: number }[];
  }) {
    const { restaurant, table, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: true,
    });

    const sessionOrders = await Order.find({
      restaurantId: restaurant._id,
      tableSessionId: session!._id,
      status: { $ne: 'CANCELLED' },
    })
      .select('_id customerName items')
      .lean();

    const firstOrder = sessionOrders[0];

    if (!firstOrder) {
      throw new AppError(
        'Please place an order during your dining session before submitting a review.',
        HTTP_STATUS.BAD_REQUEST,
        'REVIEW_ELIGIBILITY_FAILED'
      );
    }

    const existing = await Review.findOne({
      restaurantId: restaurant._id,
      tableSessionId: session!._id,
    }).lean();

    if (existing) {
      throw new AppError(
        'Feedback has already been submitted for this dining session.',
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_SESSION_REVIEW'
      );
    }

    const resolvedItemRatings =
      params.itemRatings && params.itemRatings.length > 0
        ? params.itemRatings
        : Array.from(
            new Set(
              sessionOrders.flatMap((ord) =>
                (ord.items ?? []).map((it) => it.menuItemId.toString())
              )
            )
          ).map((menuItemId) => ({
            menuItemId,
            rating: params.foodRating ?? params.overallRating,
          }));

    let review: IReview;
    try {
      review = await Review.create({
        restaurantId: restaurant._id,
        tableId: table._id,
        tableNumberSnapshot: table.tableNumber,
        tableSessionId: session!._id,
        orderId: firstOrder._id,
        customerName: params.customerName || firstOrder.customerName || 'Guest',
        overallRating: params.overallRating,
        foodRating: params.foodRating ?? params.overallRating,
        serviceRating: params.serviceRating ?? params.overallRating,
        cleanlinessRating: params.cleanlinessRating ?? params.overallRating,
        ambienceRating: params.ambienceRating ?? params.overallRating,
        comment: params.comment,
        itemRatings: resolvedItemRatings
          .filter((r) => mongoose.Types.ObjectId.isValid(r.menuItemId))
          .map((r) => ({
            menuItemId: new mongoose.Types.ObjectId(r.menuItemId),
            rating: r.rating,
          })),
      });
    } catch (err: unknown) {
      if ((err as { code?: number })?.code === 11000) {
        throw new AppError(
          'Feedback has already been submitted for this dining session.',
          HTTP_STATUS.CONFLICT,
          'DUPLICATE_SESSION_REVIEW'
        );
      }
      throw err;
    }

    await applyMenuItemRatings(restaurant._id, resolvedItemRatings);

    await notificationsService.create({
      restaurantId: restaurant._id.toString(),
      targetRoles: ['OWNER', 'MANAGER'],
      type: 'REVIEW_SUBMITTED',
      title: `New ${params.overallRating}★ Review from Table ${table.tableNumber}`,
      message: params.comment
        ? params.comment.slice(0, 120)
        : `Guest left a ${params.overallRating}/5 rating.`,
      targetType: 'Review',
      targetId: review._id.toString(),
    });

    return serializeReview(review);
  },

  async createPublicOrderReview(params: {
    slug: string;
    orderAccessToken: string;
    customerName?: string;
    overallRating: number;
    comment?: string;
    itemRatings?: { menuItemId: string; rating: number }[];
  }) {
    const normalizedSlug = params.slug.trim().toLowerCase();
    const restaurant = await Restaurant.findOne({ slug: normalizedSlug, status: 'ACTIVE' }).lean();
    if (!restaurant) {
      throw new AppError('Restaurant not found', HTTP_STATUS.NOT_FOUND, 'RESTAURANT_NOT_FOUND');
    }

    const tokenHash = hashToken(params.orderAccessToken.trim());
    const order = await Order.findOne({
      restaurantId: restaurant._id,
      orderAccessTokenHash: tokenHash,
    })
      .select('+orderAccessTokenHash')
      .lean();

    if (!order || !timingSafeEqualHex(order.orderAccessTokenHash, tokenHash)) {
      throw new AppError('Order not found', HTTP_STATUS.NOT_FOUND, 'ORDER_NOT_FOUND');
    }

    if (order.status !== 'SERVED') {
      throw new AppError(
        'You can submit a rating once your order is completed (served).',
        HTTP_STATUS.BAD_REQUEST,
        'ORDER_NOT_COMPLETED'
      );
    }

    const existing = await Review.findOne({
      restaurantId: restaurant._id,
      tableSessionId: order.tableSessionId,
    }).lean();

    if (existing) {
      throw new AppError(
        'Feedback has already been submitted for this dining session.',
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_SESSION_REVIEW'
      );
    }

    const resolvedItemRatings =
      params.itemRatings && params.itemRatings.length > 0
        ? params.itemRatings
        : Array.from(new Set((order.items ?? []).map((it) => it.menuItemId.toString()))).map(
            (menuItemId) => ({
              menuItemId,
              rating: params.overallRating,
            })
          );

    const review = await Review.create({
      restaurantId: restaurant._id,
      tableId: order.tableId,
      tableNumberSnapshot: order.tableNumberSnapshot,
      tableSessionId: order.tableSessionId,
      orderId: order._id,
      customerName: params.customerName || order.customerName || 'Guest',
      overallRating: params.overallRating,
      foodRating: params.overallRating,
      serviceRating: params.overallRating,
      cleanlinessRating: params.overallRating,
      ambienceRating: params.overallRating,
      comment: params.comment,
      itemRatings: resolvedItemRatings
        .filter((r) => mongoose.Types.ObjectId.isValid(r.menuItemId))
        .map((r) => ({
          menuItemId: new mongoose.Types.ObjectId(r.menuItemId),
          rating: r.rating,
        })),
    });

    await applyMenuItemRatings(restaurant._id, resolvedItemRatings);

    await notificationsService.create({
      restaurantId: restaurant._id.toString(),
      targetRoles: ['OWNER', 'MANAGER'],
      type: 'REVIEW_SUBMITTED',
      title: `New ${params.overallRating}★ Order Review (${order.orderNumber})`,
      message: params.comment
        ? params.comment.slice(0, 120)
        : `Guest rated ${order.orderNumber} ${params.overallRating}/5 stars.`,
      targetType: 'Review',
      targetId: review._id.toString(),
    });

    return serializeReview(review);
  },

  async listReviews(params: {
    restaurantId: string;
    rating?: number;
    page: number;
    limit: number;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjId };
    if (params.rating) filter.overallRating = params.rating;

    const skip = (params.page - 1) * params.limit;

    const [items, total, summaryAgg] = await Promise.all([
      Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(params.limit).exec(),
      Review.countDocuments(filter),
      Review.aggregate<{
        _id: null;
        count: number;
        avgOverall: number;
        avgFood: number;
        avgService: number;
        avgCleanliness: number;
        avgAmbience: number;
      }>([
        { $match: { restaurantId: restObjId } },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            avgOverall: { $avg: '$overallRating' },
            avgFood: { $avg: '$foodRating' },
            avgService: { $avg: '$serviceRating' },
            avgCleanliness: { $avg: '$cleanlinessRating' },
            avgAmbience: { $avg: '$ambienceRating' },
          },
        },
      ]),
    ]);

    const agg = summaryAgg[0];

    return {
      items: items.map(serializeReview),
      summary: {
        totalReviews: agg?.count ?? 0,
        averageOverall: agg?.avgOverall ? Number(agg.avgOverall.toFixed(2)) : 0,
        averageFood: agg?.avgFood ? Number(agg.avgFood.toFixed(2)) : 0,
        averageService: agg?.avgService ? Number(agg.avgService.toFixed(2)) : 0,
        averageCleanliness: agg?.avgCleanliness ? Number(agg.avgCleanliness.toFixed(2)) : 0,
        averageAmbience: agg?.avgAmbience ? Number(agg.avgAmbience.toFixed(2)) : 0,
      },
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async respondToReview(params: {
    restaurantId: string;
    reviewId: string;
    actorUserId: string;
    text: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const revObjId = assertValidObjectId(params.reviewId, 'reviewId');

    const review = await Review.findOne({ _id: revObjId, restaurantId: restObjId }).exec();
    if (!review) {
      throw new AppError('Review not found in this restaurant', HTTP_STATUS.NOT_FOUND, 'REVIEW_NOT_FOUND');
    }

    review.ownerResponse = {
      text: params.text.trim(),
      respondedBy: new mongoose.Types.ObjectId(params.actorUserId),
      respondedAt: new Date(),
    };
    await review.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'review.responded',
      targetType: 'Review',
      targetId: review._id,
    });

    return serializeReview(review);
  },
};
