import { getRazorpayClient, getRazorpayConfig } from '../config/razorpay.config';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

export interface RazorpayOrderCreateParams {
  amountMinor: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderSnapshot {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
  status: string;
}

export interface RazorpayPaymentSnapshot {
  id: string;
  order_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  method?: string;
  captured?: boolean;
  error_code?: string | null;
  error_description?: string | null;
}

export const razorpayService = {
  isConfigured(): boolean {
    return getRazorpayConfig().isConfigured;
  },

  getPublicKeyId(): string {
    return getRazorpayConfig().keyId;
  },

  async createOrder(params: RazorpayOrderCreateParams): Promise<{
    orderId: string;
    keyId: string;
    amountMinor: number;
    currency: string;
  }> {
    const { client, config } = getRazorpayClient();

    try {
      const order = await client.orders.create({
        amount: params.amountMinor,
        currency: params.currency.toUpperCase(),
        receipt: params.receipt.slice(0, 40),
        notes: params.notes ?? {},
      });

      return {
        orderId: order.id,
        keyId: config.keyId,
        amountMinor: Number(order.amount),
        currency: String(order.currency || 'INR').toUpperCase(),
      };
    } catch (error: unknown) {
      if (error instanceof AppError) {
        throw error;
      }
      const errObj = error as { error?: { description?: string }; message?: string };
      const detail = errObj?.error?.description || errObj?.message || 'Razorpay order creation failed';
      logger.error('Razorpay order creation failed', { receipt: params.receipt, detail });
      throw new AppError(
        `Razorpay order creation failed: ${detail}`,
        HTTP_STATUS.BAD_GATEWAY,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
  },

  async fetchOrder(orderId: string): Promise<RazorpayOrderSnapshot> {
    const { client } = getRazorpayClient();
    try {
      const order = await client.orders.fetch(orderId);
      return {
        id: order.id,
        amount: Number(order.amount),
        currency: String(order.currency || 'INR').toUpperCase(),
        receipt: order.receipt,
        status: String(order.status),
      };
    } catch (error: unknown) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'Failed to fetch order details from Razorpay.',
        HTTP_STATUS.BAD_GATEWAY,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
  },

  async fetchOrderPayments(orderId: string): Promise<RazorpayPaymentSnapshot[]> {
    const { client } = getRazorpayClient();
    try {
      const result = (await client.orders.fetchPayments(orderId)) as unknown as {
        items?: RazorpayPaymentSnapshot[];
      };
      return Array.isArray(result?.items) ? result.items : [];
    } catch (error: unknown) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'Failed to fetch payments for order from Razorpay.',
        HTTP_STATUS.BAD_GATEWAY,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
  },

  async fetchPayment(paymentId: string): Promise<RazorpayPaymentSnapshot> {
    const { client } = getRazorpayClient();
    try {
      const payment = (await client.payments.fetch(paymentId)) as unknown as RazorpayPaymentSnapshot;
      return {
        id: payment.id,
        order_id: payment.order_id,
        amount: Number(payment.amount),
        currency: String(payment.currency || 'INR').toUpperCase(),
        status: String(payment.status),
        method: payment.method,
        captured: Boolean(payment.captured),
        error_code: payment.error_code ?? null,
        error_description: payment.error_description ?? null,
      };
    } catch (error: unknown) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'Failed to verify payment status with Razorpay.',
        HTTP_STATUS.BAD_GATEWAY,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
  },

  async capturePayment(
    paymentId: string,
    amountMinor: number,
    currency = 'INR'
  ): Promise<RazorpayPaymentSnapshot> {
    const { client } = getRazorpayClient();
    try {
      const captured = (await client.payments.capture(
        paymentId,
        amountMinor,
        currency.toUpperCase()
      )) as unknown as RazorpayPaymentSnapshot;
      return {
        id: captured.id,
        order_id: captured.order_id,
        amount: Number(captured.amount),
        currency: String(captured.currency || 'INR').toUpperCase(),
        status: String(captured.status),
        captured: Boolean(captured.captured),
      };
    } catch (error: unknown) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        'Failed to capture authorized payment with Razorpay.',
        HTTP_STATUS.BAD_GATEWAY,
        'PAYMENT_GATEWAY_ERROR'
      );
    }
  },
};
