import Razorpay from 'razorpay';
import { env } from './env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';

export interface RazorpayRuntimeConfig {
  activeProvider: string;
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  isConfigured: boolean;
  isWebhookConfigured: boolean;
}

export function getRazorpayConfig(): RazorpayRuntimeConfig {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || env.PAYMENT.RAZORPAY.KEY_ID || '';
  const keySecret =
    process.env.RAZORPAY_KEY_SECRET?.trim() || env.PAYMENT.RAZORPAY.KEY_SECRET || '';
  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || env.PAYMENT.RAZORPAY.WEBHOOK_SECRET || '';
  const activeProvider =
    process.env.PAYMENT_PROVIDER?.trim().toLowerCase() || env.PAYMENT.DEFAULT_PROVIDER;

  return {
    activeProvider,
    keyId,
    keySecret,
    webhookSecret,
    isConfigured: Boolean(keyId && keySecret),
    isWebhookConfigured: Boolean(webhookSecret),
  };
}

let cachedClientKey = '';
let cachedClient: Razorpay | null = null;

export function getRazorpayClient(): { client: Razorpay; config: RazorpayRuntimeConfig } {
  const config = getRazorpayConfig();
  if (!config.isConfigured) {
    throw new AppError(
      'Razorpay credentials are not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in backend environment variables.',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'PAYMENT_PROVIDER_UNCONFIGURED'
    );
  }

  const cacheKey = `${config.keyId}:${config.keySecret.length}`;
  if (!cachedClient || cachedClientKey !== cacheKey) {
    cachedClient = new Razorpay({
      key_id: config.keyId,
      key_secret: config.keySecret,
    });
    cachedClientKey = cacheKey;
  }

  return { client: cachedClient, config };
}
