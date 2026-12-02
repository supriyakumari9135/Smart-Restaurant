import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { HTTP_STATUS } from '../constants/httpStatus';
import { AppError } from '../utils/AppError';

export const REFRESH_COOKIE_NAME = 'sr_refresh_token';
export const CSRF_COOKIE_NAME = 'sr_csrf_token';

/**
 * Protects cookie-authenticated state-changing auth routes (refresh, logout, logout-all)
 * using Origin verification + double-submit CSRF cookie/header validation.
 */
export const verifyCsrfProtection = (req: Request, _res: Response, next: NextFunction): void => {
  const origin = req.header('origin');
  if (origin && !env.CLIENT_ORIGINS.includes(origin)) {
    next(
      new AppError(
        'Cross-site request origin not permitted',
        HTTP_STATUS.FORBIDDEN,
        'CSRF_ORIGIN_MISMATCH'
      )
    );
    return;
  }

  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const csrfHeader = req.header('x-csrf-token')?.trim();
  const refreshCookie = req.signedCookies?.[REFRESH_COOKIE_NAME] as string | undefined;

  // If a refresh cookie is present, enforce double-submit token match
  if (refreshCookie) {
    if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
      next(
        new AppError(
          'Invalid or missing CSRF verification token',
          HTTP_STATUS.FORBIDDEN,
          'CSRF_TOKEN_INVALID'
        )
      );
      return;
    }
  }

  next();
};
