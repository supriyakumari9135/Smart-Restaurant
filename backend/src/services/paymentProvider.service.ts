import crypto from 'crypto';
import { env } from '../config/env';
import { getRazorpayConfig } from '../config/razorpay.config';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';
import { timingSafeEqualHex } from '../utils/crypto';
import {
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '../utils/razorpaySignature';
import { RazorpayPaymentSnapshot, razorpayService } from './razorpay.service';

export type OnlinePaymentProvider = 'RAZORPAY' | 'CASHFREE';

export interface CreateGatewayOrderResult {
  provider: OnlinePaymentProvider;
  providerOrderId: string;
  keyIdOrAppId: string;
  paymentSessionId?: string;
  amountMinor: number;
  currency: string;
}

function getRazorpayCreds() {
  const cfg = getRazorpayConfig();
  return {
    isConfigured: cfg.isConfigured,
    keyId: cfg.keyId,
    keySecret: cfg.keySecret,
    webhookSecret: cfg.webhookSecret,
  };
}

function getCashfreeCreds() {
  const appId = process.env.CASHFREE_APP_ID || env.PAYMENT.CASHFREE.APP_ID || '';
  const secretKey = process.env.CASHFREE_SECRET_KEY || env.PAYMENT.CASHFREE.SECRET_KEY || '';
  const webhookSecret =
    process.env.CASHFREE_WEBHOOK_SECRET || env.PAYMENT.CASHFREE.WEBHOOK_SECRET || secretKey;
  return {
    isConfigured: Boolean(appId && secretKey),
    appId,
    secretKey,
    webhookSecret,
  };
}

export const paymentProviderService = {
  getGatewayConfigurationStatus() {
    const rz = getRazorpayCreds();
    return {
      cashEnabled: true,
      activeOnlineProvider: 'RAZORPAY' as const,
      defaultOnlineProvider: 'razorpay',
      providers: {
        RAZORPAY: {
          configured: rz.isConfigured,
          webhookConfigured: Boolean(rz.webhookSecret),
          active: true,
        },
        CASHFREE: {
          configured: false,
          active: false,
        },
      },
    };
  },

  isConfigured(provider: OnlinePaymentProvider): boolean {
    if (provider === 'CASHFREE') {
      return false;
    }
    return getRazorpayCreds().isConfigured;
  },

  async createGatewayOrder(params: {
    provider: OnlinePaymentProvider;
    amountMinor: number;
    currency: string;
    receipt: string;
    customerName?: string;
    customerPhone?: string;
    customerEmail?: string;
    notes?: Record<string, string>;
  }): Promise<CreateGatewayOrderResult> {
    if (params.provider === 'CASHFREE') {
      throw new AppError(
        'Cashfree payment gateway is inactive. Razorpay is the active payment provider.',
        HTTP_STATUS.BAD_REQUEST,
        'PAYMENT_PROVIDER_INACTIVE'
      );
    }

    const order = await razorpayService.createOrder({
      amountMinor: params.amountMinor,
      currency: params.currency,
      receipt: params.receipt,
      notes: params.notes,
    });

    return {
      provider: 'RAZORPAY',
      providerOrderId: order.orderId,
      keyIdOrAppId: order.keyId,
      amountMinor: order.amountMinor,
      currency: order.currency,
    };
  },

  async fetchGatewayPayment(paymentId: string): Promise<RazorpayPaymentSnapshot> {
    return razorpayService.fetchPayment(paymentId);
  },

  async fetchGatewayOrderPayments(orderId: string): Promise<RazorpayPaymentSnapshot[]> {
    return razorpayService.fetchOrderPayments(orderId);
  },

  async captureGatewayPayment(
    paymentId: string,
    amountMinor: number,
    currency = 'INR'
  ): Promise<RazorpayPaymentSnapshot> {
    return razorpayService.capturePayment(paymentId, amountMinor, currency);
  },

  verifyClientSignature(params: {
    provider: OnlinePaymentProvider;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }): boolean {
    if (params.provider === 'RAZORPAY') {
      return verifyRazorpayCheckoutSignature({
        orderId: params.providerOrderId,
        paymentId: params.providerPaymentId,
        signature: params.providerSignature,
      });
    }

    const cfCreds = getCashfreeCreds();
    if (!cfCreds.isConfigured) {
      throw new AppError(
        'Cashfree credentials are not configured on the server.',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'PAYMENT_PROVIDER_UNCONFIGURED'
      );
    }

    const expected = crypto
      .createHmac('sha256', cfCreds.secretKey)
      .update(`${params.providerOrderId}|${params.providerPaymentId}`)
      .digest('hex');
    return timingSafeEqualHex(expected, params.providerSignature);
  },

  verifyWebhookSignature(params: {
    provider: OnlinePaymentProvider;
    rawBody: string;
    signatureHeader?: string;
    timestampHeader?: string;
  }): boolean {
    if (!params.signatureHeader) {
      return false;
    }

    if (params.provider === 'RAZORPAY') {
      return verifyRazorpayWebhookSignature({
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
      });
    }

    const cfCreds = getCashfreeCreds();
    const secret = cfCreds.webhookSecret || cfCreds.secretKey;
    if (!secret) {
      throw new AppError(
        'Cashfree webhook secret is not configured on the server.',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'PAYMENT_PROVIDER_UNCONFIGURED'
      );
    }

    const signedPayload = `${params.timestampHeader ?? ''}${params.rawBody}`;
    const expectedBase64 = crypto.createHmac('sha256', secret).update(signedPayload).digest('base64');
    const expectedBuf = Buffer.from(expectedBase64, 'utf8');
    const receivedBuf = Buffer.from(params.signatureHeader, 'utf8');
    if (expectedBuf.length !== receivedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, receivedBuf);
  },
};
