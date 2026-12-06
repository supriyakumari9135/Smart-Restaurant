import { Request, Response } from 'express';
import { z } from 'zod';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { OnlinePaymentProvider } from '../../services/paymentProvider.service';
import { subscriptionService } from '../../services/subscription.service';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';

export const createSubscriptionCheckoutSchema = z.object({
  planCode: z.enum(['MONTHLY', 'SIX_MONTHS']),
  provider: z.enum(['RAZORPAY', 'CASHFREE']).default('RAZORPAY'),
  idempotencyKey: z.string().trim().max(128).optional(),
});

export const verifySubscriptionCheckoutSchema = z.object({
  provider: z.enum(['RAZORPAY', 'CASHFREE']).default('RAZORPAY'),
  providerOrderId: z.string().trim().min(2).max(140),
  providerPaymentId: z.string().trim().min(2).max(140),
  providerSignature: z.string().trim().min(2).max(256),
});

export const cancelOwnerSubscriptionSchema = z.object({
  reason: z.string().trim().min(3).max(300).default('Cancelled by restaurant owner'),
});

export const getOwnerSubscription = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantId = req.tenant!.restaurantId;
    const summary = await subscriptionService.getRestaurantSubscriptionSummary(restaurantId);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Restaurant subscription summary fetched successfully.',
      data: summary,
    });
  }
);

export const createSubscriptionCheckout = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantId = req.tenant!.restaurantId;
    const result = await subscriptionService.createSubscriptionCheckoutOrder({
      restaurantId,
      planCode: req.body.planCode,
      provider: req.body.provider,
      actorUserId: req.auth!.userId,
      idempotencyKey: req.body.idempotencyKey,
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Subscription payment order created.',
      data: result,
    });
  }
);

export const verifySubscriptionCheckout = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantId = req.tenant!.restaurantId;
    const result = await subscriptionService.verifySubscriptionPayment({
      restaurantId,
      provider: req.body.provider,
      providerOrderId: req.body.providerOrderId,
      providerPaymentId: req.body.providerPaymentId,
      providerSignature: req.body.providerSignature,
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: result.deduplicated
        ? 'Subscription payment already verified.'
        : 'Subscription payment verified and activated.',
      data: result,
    });
  }
);

export const reconcileOwnerSubscriptionPayments = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantId = req.tenant!.restaurantId;
    const summary = await subscriptionService.reconcilePendingSubscriptionPayments({
      restaurantId,
      limit: 10,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message:
        summary.reconciled > 0
          ? 'Pending payment verified and subscription activated.'
          : 'No pending Razorpay payments needed activation.',
      data: summary,
    });
  }
);

export const cancelOwnerSubscription = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const restaurantId = req.tenant!.restaurantId;
    const sub = await subscriptionService.cancelSubscription({
      restaurantId,
      reason: req.body.reason,
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Subscription cancelled.',
      data: sub,
    });
  }
);

export const handleSubscriptionWebhook = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const rawProvider = String(req.params.provider || '').toUpperCase();
    if (rawProvider !== 'RAZORPAY' && rawProvider !== 'CASHFREE') {
      throw new AppError('Unsupported payment provider', HTTP_STATUS.BAD_REQUEST, 'INVALID_PROVIDER');
    }

    const provider = rawProvider as OnlinePaymentProvider;
    const rawBody =
      (req as Request & { rawBody?: Buffer }).rawBody?.toString('utf8') ??
      JSON.stringify(req.body ?? {});

    const signatureHeader =
      provider === 'RAZORPAY'
        ? req.header('x-razorpay-signature')
        : req.header('x-webhook-signature');
    const timestampHeader = req.header('x-webhook-timestamp');
    const eventId =
      req.header('x-razorpay-event-id') || req.header('x-webhook-id') || undefined;

    const result = await subscriptionService.handleSubscriptionWebhook({
      provider,
      rawBody,
      signatureHeader: signatureHeader ?? undefined,
      timestampHeader: timestampHeader ?? undefined,
      eventId,
      payload: (req.body ?? {}) as Record<string, unknown>,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: result.deduplicated ? 'Webhook already processed.' : 'Webhook processed.',
      data: result,
    });
  }
);
