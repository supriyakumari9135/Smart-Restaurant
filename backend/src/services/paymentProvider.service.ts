import crypto from 'crypto';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';
import { timingSafeEqualHex } from '../utils/crypto';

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
  const keyId = process.env.RAZORPAY_KEY_ID || env.PAYMENT.RAZORPAY.KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || env.PAYMENT.RAZORPAY.KEY_SECRET || '';
  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET || env.PAYMENT.RAZORPAY.WEBHOOK_SECRET || '';
  return {
    isConfigured: Boolean(keyId && keySecret),
    keyId,
    keySecret,
    webhookSecret,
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
    const cf = getCashfreeCreds();
    return {
      cashEnabled: true,
      defaultOnlineProvider: env.PAYMENT.DEFAULT_PROVIDER,
      providers: {
        RAZORPAY: { configured: rz.isConfigured },
        CASHFREE: { configured: cf.isConfigured },
      },
    };
  },

  isConfigured(provider: OnlinePaymentProvider): boolean {
    return provider === 'RAZORPAY' ? getRazorpayCreds().isConfigured : getCashfreeCreds().isConfigured;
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
    if (params.provider === 'RAZORPAY') {
      const creds = getRazorpayCreds();
      if (!creds.isConfigured) {
        throw new AppError(
          'Razorpay credentials are not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET or settle via Cash.',
          HTTP_STATUS.SERVICE_UNAVAILABLE,
          'PAYMENT_PROVIDER_UNCONFIGURED'
        );
      }

      const authHeader = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: params.amountMinor,
          currency: params.currency.toUpperCase(),
          receipt: params.receipt,
          notes: params.notes ?? {},
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        throw new AppError(
          `Razorpay order creation failed: ${text || response.statusText}`,
          HTTP_STATUS.BAD_GATEWAY,
          'PAYMENT_GATEWAY_ERROR'
        );
      }

      const payload = (await response.json()) as { id: string; amount: number; currency: string };
      return {
        provider: 'RAZORPAY',
        providerOrderId: payload.id,
        keyIdOrAppId: creds.keyId,
        amountMinor: payload.amount,
        currency: payload.currency,
      };
    }

    const cfCreds = getCashfreeCreds();
    if (!cfCreds.isConfigured) {
      throw new AppError(
        'Cashfree credentials are not configured on the server. Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY or settle via Cash.',
        HTTP_STATUS.SERVICE_UNAVAILABLE,
        'PAYMENT_PROVIDER_UNCONFIGURED'
      );
    }

    const baseUrl =
      (process.env.CASHFREE_ENV || env.PAYMENT.CASHFREE.ENV) === 'production'
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg';

    const orderAmount = Number((params.amountMinor / 100).toFixed(2));
    const response = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'x-client-id': cfCreds.appId,
        'x-client-secret': cfCreds.secretKey,
        'x-api-version': '2023-08-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        order_id: params.receipt,
        order_amount: orderAmount,
        order_currency: params.currency.toUpperCase(),
        customer_details: {
          customer_id: params.notes?.tableSessionId || 'guest',
          customer_name: params.customerName || 'Diner',
          customer_phone: params.customerPhone || '9999999999',
          customer_email: params.customerEmail || 'guest@smartrestaurantos.local',
        },
        order_meta: params.notes,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new AppError(
        `Cashfree order creation failed: ${text || response.statusText}`,
        HTTP_STATUS.BAD_GATEWAY,
        'PAYMENT_GATEWAY_ERROR'
      );
    }

    const payload = (await response.json()) as {
      order_id: string;
      cf_order_id?: string | number;
      payment_session_id?: string;
    };

    return {
      provider: 'CASHFREE',
      providerOrderId: String(payload.order_id || payload.cf_order_id),
      keyIdOrAppId: cfCreds.appId,
      paymentSessionId: payload.payment_session_id,
      amountMinor: params.amountMinor,
      currency: params.currency,
    };
  },

  verifyClientSignature(params: {
    provider: OnlinePaymentProvider;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }): boolean {
    if (params.provider === 'RAZORPAY') {
      const creds = getRazorpayCreds();
      if (!creds.isConfigured) {
        throw new AppError(
          'Razorpay credentials are not configured on the server.',
          HTTP_STATUS.SERVICE_UNAVAILABLE,
          'PAYMENT_PROVIDER_UNCONFIGURED'
        );
      }
      const expected = crypto
        .createHmac('sha256', creds.keySecret)
        .update(`${params.providerOrderId}|${params.providerPaymentId}`)
        .digest('hex');
      return timingSafeEqualHex(expected, params.providerSignature);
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
      const creds = getRazorpayCreds();
      const secret = creds.webhookSecret || creds.keySecret;
      if (!secret) {
        throw new AppError(
          'Razorpay webhook secret is not configured on the server.',
          HTTP_STATUS.SERVICE_UNAVAILABLE,
          'PAYMENT_PROVIDER_UNCONFIGURED'
        );
      }

      const expected = crypto.createHmac('sha256', secret).update(params.rawBody).digest('hex');
      return timingSafeEqualHex(expected, params.signatureHeader);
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
