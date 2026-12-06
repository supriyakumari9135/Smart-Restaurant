import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';

export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.IS_TEST ? 10000 : 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.',
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
    },
  },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.IS_TEST ? 1000 : 25,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please wait a few minutes and try again.',
    error: {
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
    },
  },
});

export const publicQrRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.IS_TEST ? 1000 : 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many QR scan requests. Please wait a moment and try again.',
    error: {
      code: 'QR_RATE_LIMIT_EXCEEDED',
    },
  },
});

export const publicMenuRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.IS_TEST ? 1000 : 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many public menu requests. Please wait a moment and try again.',
    error: {
      code: 'PUBLIC_MENU_RATE_LIMIT_EXCEEDED',
    },
  },
});

export const publicOrderRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: env.IS_TEST ? 1000 : 90,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many ordering requests from this device. Please wait a moment and try again.',
    error: {
      code: 'ORDER_RATE_LIMIT_EXCEEDED',
    },
  },
});

export const paymentRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.IS_TEST ? 1000 : 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
  message: {
    success: false,
    message: 'Too many payment requests. Please wait a moment before trying again.',
    error: {
      code: 'PAYMENT_RATE_LIMIT_EXCEEDED',
    },
  },
});
