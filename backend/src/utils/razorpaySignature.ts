import crypto from 'crypto';
import {
  validatePaymentVerification,
  validateWebhookSignature,
} from 'razorpay/dist/utils/razorpay-utils';
import { getRazorpayConfig } from '../config/razorpay.config';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from './AppError';
import { timingSafeEqualHex } from './crypto';

export function verifyRazorpayCheckoutSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const config = getRazorpayConfig();
  if (!config.isConfigured) {
    throw new AppError(
      'Razorpay credentials are not configured on the server.',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'PAYMENT_PROVIDER_UNCONFIGURED'
    );
  }

  try {
    const sdkVerified = validatePaymentVerification(
      {
        order_id: params.orderId,
        payment_id: params.paymentId,
      },
      params.signature,
      config.keySecret
    );
    if (sdkVerified) {
      return true;
    }
  } catch {
    // Fall back to explicit constant-time comparison below
  }

  const expected = crypto
    .createHmac('sha256', config.keySecret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest('hex');

  return timingSafeEqualHex(expected, params.signature);
}

export function verifyRazorpayWebhookSignature(params: {
  rawBody: string;
  signatureHeader?: string;
}): boolean {
  if (!params.signatureHeader) {
    return false;
  }

  const config = getRazorpayConfig();
  if (!config.webhookSecret) {
    throw new AppError(
      'Razorpay webhook secret (RAZORPAY_WEBHOOK_SECRET) is not configured on the server.',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'PAYMENT_PROVIDER_UNCONFIGURED'
    );
  }

  try {
    return validateWebhookSignature(
      params.rawBody,
      params.signatureHeader,
      config.webhookSecret
    );
  } catch {
    return false;
  }
}
