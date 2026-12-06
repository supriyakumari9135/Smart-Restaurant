import { Request, Response } from 'express';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { PaymentStatus } from '../../models/order.model';
import { PaymentProvider } from '../../models/payment.model';
import { SubscriptionPayment } from '../../models/subscriptionPayment.model';
import { OnlinePaymentProvider } from '../../services/paymentProvider.service';
import { subscriptionService } from '../../services/subscription.service';
import { asyncHandler } from '../../utils/asyncHandler';
import { paymentsService } from './payments.service';

export const listPayments = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const query = (res.locals.validated?.query ?? {}) as {
    provider?: PaymentProvider;
    status?: PaymentStatus;
    billId?: string;
    page?: number;
    limit?: number;
  };

  const result = await paymentsService.listPayments({
    restaurantId: req.tenant!.restaurantId,
    provider: query.provider,
    status: query.status,
    billId: query.billId,
    page: query.page ?? 1,
    limit: query.limit ?? 30,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Payments fetched successfully.',
    data: result.items,
    gatewayConfig: result.gatewayConfig,
    meta: result.meta,
  });
});

export const createPaymentIntent = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await paymentsService.createOnlinePaymentIntent({
      restaurantId: req.tenant!.restaurantId,
      billId: req.body.billId,
      provider: req.body.provider as OnlinePaymentProvider,
      idempotencyKey: req.body.idempotencyKey,
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'Online payment intent created.',
      data: result,
    });
  }
);

export const verifyPayment = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const providerOrderId = String(req.body.providerOrderId || req.body.razorpay_order_id || '');
  const providerPaymentId = String(req.body.providerPaymentId || req.body.razorpay_payment_id || '');
  const providerSignature = String(req.body.providerSignature || req.body.razorpay_signature || '');
  const paymentId = req.body.paymentId ? String(req.body.paymentId) : undefined;

  // If verifying a subscription payment (either no POS paymentId or matching a SubscriptionPayment order)
  if (!paymentId) {
    const subResult = await subscriptionService.verifySubscriptionPayment({
      restaurantId: req.tenant!.restaurantId,
      provider: (req.body.provider as OnlinePaymentProvider) ?? 'RAZORPAY',
      providerOrderId,
      providerPaymentId,
      providerSignature,
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: subResult.deduplicated
        ? 'Subscription payment already verified.'
        : 'Subscription payment verified and activated.',
      data: subResult,
    });
    return;
  }

  const subPaymentMatch = await SubscriptionPayment.exists({
    $or: [{ _id: paymentId }, { providerOrderId }],
  });

  if (subPaymentMatch) {
    const subResult = await subscriptionService.verifySubscriptionPayment({
      restaurantId: req.tenant!.restaurantId,
      provider: (req.body.provider as OnlinePaymentProvider) ?? 'RAZORPAY',
      providerOrderId,
      providerPaymentId,
      providerSignature,
      actorUserId: req.auth!.userId,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: subResult.deduplicated
        ? 'Subscription payment already verified.'
        : 'Subscription payment verified and activated.',
      data: subResult,
    });
    return;
  }

  const result = await paymentsService.verifyOnlinePayment({
    restaurantId: req.tenant?.restaurantId,
    paymentId,
    providerOrderId,
    providerPaymentId,
    providerSignature,
    actorUserId: req.auth?.userId,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Payment signature verified successfully.',
    data: result,
  });
});

export const refundPayment = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await paymentsService.refundPayment({
    restaurantId: req.tenant!.restaurantId,
    paymentId: String(req.params.id),
    actorUserId: req.auth!.userId,
    amount: req.body.amount,
    reason: req.body.reason,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Payment refunded successfully.',
    data: result,
  });
});

export const handlePaymentWebhook = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const rawBody =
      (req as Request & { rawBody?: Buffer }).rawBody?.toString('utf8') ?? JSON.stringify(req.body);
    const providerParam = String(req.query.provider ?? req.body?.provider ?? 'RAZORPAY').toUpperCase();
    const provider: OnlinePaymentProvider = providerParam === 'CASHFREE' ? 'CASHFREE' : 'RAZORPAY';

    const signatureHeader =
      provider === 'RAZORPAY'
        ? req.get('x-razorpay-signature')
        : req.get('x-webhook-signature');
    const timestampHeader = req.get('x-webhook-timestamp');
    const eventId = req.get('x-razorpay-event-id') || req.get('x-webhook-id') || undefined;
    const payload = (req.body ?? {}) as Record<string, unknown>;

    // Try subscription webhook handling first (handles signature check + idempotency atomically)
    const subResult = await subscriptionService.handleSubscriptionWebhook({
      provider,
      rawBody,
      signatureHeader,
      timestampHeader,
      eventId,
      payload,
    });

    if (subResult.handled || subResult.deduplicated) {
      res.status(HTTP_STATUS.OK).json({
        success: true,
        message: subResult.deduplicated ? 'Webhook already processed.' : 'Webhook processed.',
        data: subResult,
      });
      return;
    }

    const posResult = await paymentsService.processWebhook({
      provider,
      rawBody,
      signatureHeader,
      timestampHeader,
      eventId,
      payload,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Webhook processed.',
      data: posResult,
    });
  }
);
