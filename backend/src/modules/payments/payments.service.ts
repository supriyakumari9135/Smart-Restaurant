import mongoose from 'mongoose';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { SOCKET_EVENTS } from '../../constants/socketEvents';
import { Bill } from '../../models/bill.model';
import { Order, PaymentStatus } from '../../models/order.model';
import { IPayment, Payment, PaymentProvider } from '../../models/payment.model';
import { auditService } from '../../services/audit.service';
import { OnlinePaymentProvider, paymentProviderService } from '../../services/paymentProvider.service';
import { realtimeService } from '../../services/realtime.service';
import { AppError } from '../../utils/AppError';
import { resolvePublicQrTableAndSession } from '../../utils/publicQrContext';
import { assertValidObjectId } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';
import { notificationsService } from '../notifications/notifications.service';
import { fromMinorUnits, toMinorUnits } from '../orders/orderPricing.service';

function serializePayment(doc: IPayment) {
  return {
    id: doc._id.toString(),
    restaurantId: doc.restaurantId.toString(),
    billId: doc.billId.toString(),
    tableSessionId: doc.tableSessionId.toString(),
    orderIds: doc.orderIds.map((id) => id.toString()),
    provider: doc.provider,
    providerOrderId: doc.providerOrderId ?? null,
    providerPaymentId: doc.providerPaymentId ?? null,
    amount: doc.amount,
    amountMinor: doc.amountMinor,
    refundedAmount: doc.refundedAmount,
    refundedAmountMinor: doc.refundedAmountMinor,
    refundReason: doc.refundReason ?? null,
    currency: doc.currency,
    status: doc.status,
    idempotencyKey: doc.idempotencyKey,
    failureReason: doc.failureReason ?? null,
    verifiedAt: doc.verifiedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function applyVerifiedPaymentSettlement(params: {
  payment: IPayment;
  providerPaymentId: string;
  providerSignature?: string;
  webhookEventId?: string;
  actorUserId?: string;
}) {
  const settledResult = await runInTransaction(async (dbSession) => {
    const payment = await Payment.findById(params.payment._id).session(dbSession);
    if (!payment) {
      throw new AppError('Payment record not found', HTTP_STATUS.NOT_FOUND, 'PAYMENT_NOT_FOUND');
    }

    if (
      params.webhookEventId &&
      payment.processedWebhookEventIds.includes(params.webhookEventId)
    ) {
      return { payment, bill: await Bill.findById(payment.billId).session(dbSession), deduplicated: true };
    }

    if (payment.status === 'PAID' || payment.status === 'REFUNDED' || payment.status === 'PARTIALLY_REFUNDED') {
      if (params.webhookEventId) {
        payment.processedWebhookEventIds.push(params.webhookEventId);
        await payment.save({ session: dbSession });
      }
      return { payment, bill: await Bill.findById(payment.billId).session(dbSession), deduplicated: true };
    }

    const bill = await Bill.findOne({
      _id: payment.billId,
      restaurantId: payment.restaurantId,
    }).session(dbSession);

    if (!bill) {
      throw new AppError('Associated bill not found', HTTP_STATUS.NOT_FOUND, 'BILL_NOT_FOUND');
    }

    payment.status = 'PAID';
    payment.providerPaymentId = params.providerPaymentId;
    if (params.providerSignature) payment.providerSignature = params.providerSignature;
    payment.verifiedAt = new Date();
    if (params.webhookEventId) {
      payment.processedWebhookEventIds.push(params.webhookEventId);
    }
    await payment.save({ session: dbSession });

    bill.paidAmountMinor += payment.amountMinor;
    bill.paidAmount = fromMinorUnits(bill.paidAmountMinor);
    if (bill.paidAmountMinor >= bill.totalAmountMinor) {
      bill.paymentStatus = 'PAID';
      bill.status = 'PAID';
      bill.settledAt = new Date();
      if (params.actorUserId) bill.settledBy = new mongoose.Types.ObjectId(params.actorUserId);
    } else {
      bill.paymentStatus = 'PARTIALLY_PAID';
    }
    await bill.save({ session: dbSession });

    if (bill.paymentStatus === 'PAID') {
      await Order.updateMany(
        { _id: { $in: bill.orderIds }, restaurantId: bill.restaurantId },
        { $set: { paymentStatus: 'PAID', billId: bill._id } },
        { session: dbSession }
      );
    }

    return { payment, bill, deduplicated: false };
  });

  if (!settledResult.deduplicated && settledResult.bill) {
    const restIdStr = settledResult.payment.restaurantId.toString();
    realtimeService.emitToRestaurant(restIdStr, SOCKET_EVENTS.PAYMENT_COMPLETED, {
      payment: serializePayment(settledResult.payment),
      billId: settledResult.bill._id.toString(),
      paymentStatus: settledResult.bill.paymentStatus,
    });
    realtimeService.emitToTable(
      restIdStr,
      settledResult.bill.tableId.toString(),
      SOCKET_EVENTS.PAYMENT_COMPLETED,
      {
        payment: serializePayment(settledResult.payment),
        billId: settledResult.bill._id.toString(),
        paymentStatus: settledResult.bill.paymentStatus,
      }
    );

    await notificationsService.create({
      restaurantId: restIdStr,
      targetRoles: ['OWNER', 'MANAGER'],
      type: 'PAYMENT_COMPLETED',
      title: `Online Payment Received (${settledResult.bill.billNumber})`,
      message: `${settledResult.payment.currency} ${settledResult.payment.amount.toFixed(2)} paid via ${settledResult.payment.provider}.`,
      targetType: 'Payment',
      targetId: settledResult.payment._id.toString(),
    });
  }

  return settledResult;
}

export const paymentsService = {
  async listPayments(params: {
    restaurantId: string;
    provider?: PaymentProvider;
    status?: PaymentStatus;
    billId?: string;
    page: number;
    limit: number;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restObjId };
    if (params.provider) filter.provider = params.provider;
    if (params.status) filter.status = params.status;
    if (params.billId) {
      assertValidObjectId(params.billId, 'billId');
      filter.billId = new mongoose.Types.ObjectId(params.billId);
    }

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await Promise.all([
      Payment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(params.limit).exec(),
      Payment.countDocuments(filter),
    ]);

    return {
      items: items.map(serializePayment),
      gatewayConfig: paymentProviderService.getGatewayConfigurationStatus(),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async createOnlinePaymentIntent(params: {
    restaurantId: string;
    billId: string;
    provider: OnlinePaymentProvider;
    idempotencyKey: string;
    actorUserId?: string;
    tableSessionIdRestriction?: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const billObjId = assertValidObjectId(params.billId, 'billId');

    const existingIdempotent = await Payment.findOne({
      restaurantId: restObjId,
      idempotencyKey: params.idempotencyKey,
    }).exec();

    if (existingIdempotent) {
      return {
        payment: serializePayment(existingIdempotent),
        gateway: {
          provider: existingIdempotent.provider,
          providerOrderId: existingIdempotent.providerOrderId,
          amountMinor: existingIdempotent.amountMinor,
          currency: existingIdempotent.currency,
        },
        idempotentReplay: true,
      };
    }

    const bill = await Bill.findOne({ _id: billObjId, restaurantId: restObjId }).exec();
    if (!bill) {
      throw new AppError('Bill not found in this restaurant', HTTP_STATUS.NOT_FOUND, 'BILL_NOT_FOUND');
    }
    if (
      params.tableSessionIdRestriction &&
      bill.tableSessionId.toString() !== params.tableSessionIdRestriction
    ) {
      throw new AppError(
        'This bill does not belong to your table session',
        HTTP_STATUS.FORBIDDEN,
        'BILL_SESSION_MISMATCH'
      );
    }

    if (bill.status === 'VOID' || bill.paymentStatus === 'PAID') {
      throw new AppError(
        `Bill cannot accept online payment in status ${bill.paymentStatus}`,
        HTTP_STATUS.BAD_REQUEST,
        'BILL_NOT_PAYABLE'
      );
    }

    const balanceDueMinor = Math.max(0, bill.totalAmountMinor - bill.paidAmountMinor);
    if (balanceDueMinor <= 0) {
      throw new AppError('Bill balance is already zero', HTTP_STATUS.BAD_REQUEST, 'ZERO_BALANCE_DUE');
    }

    const gatewayOrder = await paymentProviderService.createGatewayOrder({
      provider: params.provider,
      amountMinor: balanceDueMinor,
      currency: bill.currency,
      receipt: `${bill.billNumber}-${Date.now()}`,
      notes: {
        restaurantId: params.restaurantId,
        billId: bill._id.toString(),
        tableSessionId: bill.tableSessionId.toString(),
      },
    });

    const payment = await Payment.create({
      restaurantId: restObjId,
      billId: bill._id,
      tableSessionId: bill.tableSessionId,
      orderIds: bill.orderIds,
      provider: params.provider,
      providerOrderId: gatewayOrder.providerOrderId,
      amountMinor: balanceDueMinor,
      amount: fromMinorUnits(balanceDueMinor),
      refundedAmountMinor: 0,
      refundedAmount: 0,
      currency: bill.currency,
      status: 'PENDING',
      idempotencyKey: params.idempotencyKey,
      recordedBy: params.actorUserId ? new mongoose.Types.ObjectId(params.actorUserId) : undefined,
    });

    return {
      payment: serializePayment(payment),
      gateway: gatewayOrder,
      idempotentReplay: false,
    };
  },

  async createPublicOnlinePaymentByQr(params: {
    slug: string;
    qrToken: string;
    billId: string;
    provider: OnlinePaymentProvider;
    idempotencyKey: string;
  }) {
    const { restaurant, session } = await resolvePublicQrTableAndSession({
      slug: params.slug,
      qrToken: params.qrToken,
      requireActiveSession: true,
    });

    return this.createOnlinePaymentIntent({
      restaurantId: restaurant._id.toString(),
      billId: params.billId,
      provider: params.provider,
      idempotencyKey: params.idempotencyKey,
      tableSessionIdRestriction: session!._id.toString(),
    });
  },

  async verifyOnlinePayment(params: {
    restaurantId?: string;
    paymentId: string;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
    actorUserId?: string;
  }) {
    const paymentObjId = assertValidObjectId(params.paymentId, 'paymentId');
    const filter: Record<string, unknown> = { _id: paymentObjId };
    if (params.restaurantId) {
      filter.restaurantId = new mongoose.Types.ObjectId(params.restaurantId);
    }

    const payment = await Payment.findOne(filter).exec();
    if (!payment) {
      throw new AppError('Payment record not found', HTTP_STATUS.NOT_FOUND, 'PAYMENT_NOT_FOUND');
    }

    if (payment.provider !== 'RAZORPAY' && payment.provider !== 'CASHFREE') {
      throw new AppError(
        'Cash payments cannot be verified as online gateway payments',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_PAYMENT_PROVIDER'
      );
    }

    if (payment.providerOrderId !== params.providerOrderId) {
      throw new AppError(
        'Payment order reference mismatch',
        HTTP_STATUS.BAD_REQUEST,
        'PAYMENT_ORDER_MISMATCH'
      );
    }

    const isValid = paymentProviderService.verifyClientSignature({
      provider: payment.provider,
      providerOrderId: params.providerOrderId,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
    });

    if (!isValid) {
      payment.status = 'FAILED';
      payment.failureReason = 'Invalid cryptographic gateway signature';
      await payment.save();
      realtimeService.emitToRestaurant(payment.restaurantId.toString(), SOCKET_EVENTS.PAYMENT_FAILED, {
        paymentId: payment._id.toString(),
        billId: payment.billId.toString(),
      });
      throw new AppError(
        'Payment signature verification failed',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_PAYMENT_SIGNATURE'
      );
    }

    const settled = await applyVerifiedPaymentSettlement({
      payment,
      providerPaymentId: params.providerPaymentId,
      providerSignature: params.providerSignature,
      actorUserId: params.actorUserId,
    });

    return {
      payment: serializePayment(settled.payment),
      deduplicated: settled.deduplicated,
    };
  },

  async processWebhook(params: {
    provider: OnlinePaymentProvider;
    rawBody: string;
    signatureHeader?: string;
    timestampHeader?: string;
    eventId?: string;
    payload: Record<string, unknown>;
  }) {
    const verified = paymentProviderService.verifyWebhookSignature({
      provider: params.provider,
      rawBody: params.rawBody,
      signatureHeader: params.signatureHeader,
      timestampHeader: params.timestampHeader,
    });

    if (!verified) {
      throw new AppError(
        'Webhook signature verification failed',
        HTTP_STATUS.UNAUTHORIZED,
        'INVALID_WEBHOOK_SIGNATURE'
      );
    }

    // Extract standardized order/payment/event references from Razorpay or Cashfree webhook structures
    const eventType = String(params.payload.event ?? params.payload.type ?? '');
    const payloadObj = params.payload.payload as Record<string, unknown> | undefined;
    const paymentEntity = (payloadObj?.payment as Record<string, unknown> | undefined)?.entity as
      | Record<string, unknown>
      | undefined;
    const cfData = params.payload.data as Record<string, unknown> | undefined;
    const cfOrder = cfData?.order as Record<string, unknown> | undefined;
    const cfPayment = cfData?.payment as Record<string, unknown> | undefined;

    const providerOrderId = String(
      paymentEntity?.order_id ?? cfOrder?.order_id ?? params.payload.order_id ?? ''
    );
    const providerPaymentId = String(
      paymentEntity?.id ?? cfPayment?.cf_payment_id ?? params.payload.payment_id ?? ''
    );
    const webhookEventId =
      params.eventId ||
      String(
        params.payload.event_id ??
          `${params.provider}:${eventType}:${providerOrderId}:${providerPaymentId}`
      );

    if (!providerOrderId) {
      return { processed: false, reason: 'No providerOrderId present in webhook payload' };
    }

    const payment = await Payment.findOne({
      provider: params.provider,
      providerOrderId,
    }).exec();

    if (!payment) {
      return { processed: false, reason: 'Payment intent not found for providerOrderId' };
    }

    const isSuccessEvent =
      eventType.includes('captured') ||
      eventType.includes('paid') ||
      eventType === 'PAYMENT_SUCCESS_WEBHOOK';

    if (isSuccessEvent) {
      const settled = await applyVerifiedPaymentSettlement({
        payment,
        providerPaymentId: providerPaymentId || `webhook-${Date.now()}`,
        webhookEventId,
      });
      return {
        processed: true,
        deduplicated: settled.deduplicated,
        paymentId: settled.payment._id.toString(),
        status: settled.payment.status,
      };
    }

    if (eventType.includes('failed')) {
      if (!payment.processedWebhookEventIds.includes(webhookEventId)) {
        payment.status = 'FAILED';
        payment.failureReason = String(
          paymentEntity?.error_description ?? cfPayment?.payment_message ?? 'Gateway payment failed'
        );
        payment.processedWebhookEventIds.push(webhookEventId);
        await payment.save();
        realtimeService.emitToRestaurant(
          payment.restaurantId.toString(),
          SOCKET_EVENTS.PAYMENT_FAILED,
          { paymentId: payment._id.toString(), billId: payment.billId.toString() }
        );
      }
      return { processed: true, paymentId: payment._id.toString(), status: payment.status };
    }

    return { processed: true, ignoredEvent: eventType };
  },

  async refundPayment(params: {
    restaurantId: string;
    paymentId: string;
    actorUserId: string;
    amount?: number;
    reason: string;
  }) {
    const restObjId = new mongoose.Types.ObjectId(params.restaurantId);
    const payObjId = assertValidObjectId(params.paymentId, 'paymentId');

    const result = await runInTransaction(async (dbSession) => {
      const payment = await Payment.findOne({ _id: payObjId, restaurantId: restObjId }).session(
        dbSession
      );
      if (!payment) {
        throw new AppError('Payment not found in this restaurant', HTTP_STATUS.NOT_FOUND, 'PAYMENT_NOT_FOUND');
      }
      if (payment.status !== 'PAID' && payment.status !== 'PARTIALLY_REFUNDED') {
        throw new AppError(
          `Cannot refund payment in ${payment.status} state`,
          HTTP_STATUS.BAD_REQUEST,
          'PAYMENT_NOT_REFUNDABLE'
        );
      }

      const refundableMinor = Math.max(0, payment.amountMinor - payment.refundedAmountMinor);
      const refundMinor =
        params.amount !== undefined ? toMinorUnits(params.amount) : refundableMinor;

      if (refundMinor <= 0 || refundMinor > refundableMinor) {
        throw new AppError(
          `Refund amount must be between 0.01 and ${fromMinorUnits(refundableMinor)}`,
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_REFUND_AMOUNT'
        );
      }

      payment.refundedAmountMinor += refundMinor;
      payment.refundedAmount = fromMinorUnits(payment.refundedAmountMinor);
      payment.refundReason = params.reason;
      payment.status =
        payment.refundedAmountMinor >= payment.amountMinor ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      await payment.save({ session: dbSession });

      const bill = await Bill.findOne({ _id: payment.billId, restaurantId: restObjId }).session(
        dbSession
      );
      if (bill) {
        bill.refundedAmountMinor += refundMinor;
        bill.refundedAmount = fromMinorUnits(bill.refundedAmountMinor);
        bill.paidAmountMinor = Math.max(0, bill.paidAmountMinor - refundMinor);
        bill.paidAmount = fromMinorUnits(bill.paidAmountMinor);

        if (bill.refundedAmountMinor >= bill.totalAmountMinor || bill.paidAmountMinor === 0) {
          bill.paymentStatus = 'REFUNDED';
        } else {
          bill.paymentStatus = 'PARTIALLY_PAID';
        }
        await bill.save({ session: dbSession });

        await Order.updateMany(
          { _id: { $in: bill.orderIds }, restaurantId: restObjId },
          { $set: { paymentStatus: bill.paymentStatus } },
          { session: dbSession }
        );
      }

      return payment;
    });

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restObjId,
      action: 'payment.refunded',
      targetType: 'Payment',
      targetId: result._id,
      metadata: {
        refundedAmount: result.refundedAmount,
        status: result.status,
        reason: params.reason,
      },
    });

    return serializePayment(result);
  },
};
