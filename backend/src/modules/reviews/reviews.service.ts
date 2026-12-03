import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { Order } from '../../models/order.model';
import { IReview, Review } from '../../models/review.model';
import { auditService } from '../../services/audit.service';
import { AppError } from '../../utils/AppError';
import { resolvePublicQrTableAndSession } from '../../utils/publicQrContext';
import { assertValidObjectId } from '../../utils/sanitize';
import { notificationsService } from '../notifications/notifications.service';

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
  }) {
    const { restaurant, table, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: true,
    });

    const firstOrder = await Order.findOne({
      restaurantId: restaurant._id,
      tableSessionId: session!._id,
      status: { $ne: 'CANCELLED' },
    })
      .select('_id customerName')
      .lean();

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
