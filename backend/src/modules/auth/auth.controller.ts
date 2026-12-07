import { Request, Response } from 'express';
import { env } from '../../config/env';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { CSRF_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../../middleware/csrf.middleware';
import { emailService } from '../../services/email.service';
import { asyncHandler } from '../../utils/asyncHandler';
import { AppError } from '../../utils/AppError';
import { generateOpaqueToken } from '../../utils/crypto';
import { AuthSessionResult, RequestClientMeta, authService } from './auth.service';

function extractClientMeta(req: Request): RequestClientMeta {
  return {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  };
}

export function setAuthCookies(
  res: Response,
  rawRefreshToken: string,
  expiresAt: Date
): void {
  const maxAge = Math.max(0, expiresAt.getTime() - Date.now());
  const sameSitePolicy = env.IS_PRODUCTION ? 'none' : 'lax';

  res.cookie(REFRESH_COOKIE_NAME, rawRefreshToken, {
    httpOnly: true,
    signed: true,
    secure: env.IS_PRODUCTION,
    sameSite: sameSitePolicy,
    path: '/api/v1/auth',
    maxAge,
  });

  res.cookie(CSRF_COOKIE_NAME, generateOpaqueToken(24), {
    httpOnly: false,
    secure: env.IS_PRODUCTION,
    sameSite: sameSitePolicy,
    path: '/',
    maxAge,
  });
}

export function clearAuthCookies(res: Response): void {
  const sameSitePolicy = env.IS_PRODUCTION ? 'none' : 'lax';

  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    signed: true,
    secure: env.IS_PRODUCTION,
    sameSite: sameSitePolicy,
    path: '/api/v1/auth',
  });

  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    secure: env.IS_PRODUCTION,
    sameSite: sameSitePolicy,
    path: '/',
  });
}

export function formatSessionPayload(session: AuthSessionResult) {
  return {
    accessToken: session.accessToken,
    refreshToken: session.rawRefreshToken,
    refreshExpiresAt: session.refreshExpiresAt.toISOString(),
    user: session.user,
    memberships: session.memberships,
    activeMembership: session.activeMembership,
    requiresRestaurantSelection: session.requiresRestaurantSelection,
    requiresOnboarding: session.requiresOnboarding,
  };
}

export const register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const result = await authService.registerOwner(req.body, extractClientMeta(req));

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    message:
      'Account request submitted for admin review. Save your Tracking ID to monitor approval status.',
    data: result,
  });
});

export const trackRegistrationStatus = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    const query = (res.locals.validated?.query ?? {}) as {
      trackingId?: string;
      email?: string;
    };
    const data = await authService.trackRegistrationStatus(query);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Registration status fetched.',
      data,
    });
  }
);

export const verifyEmail = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const session = await authService.verifyEmail(req.body, extractClientMeta(req));
  setAuthCookies(res, session.rawRefreshToken, session.refreshExpiresAt);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Email verified successfully.',
    data: formatSessionPayload(session),
  });
});

export const resendVerification = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const result = await authService.resendVerification(req.body);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'If the account is awaiting verification, a new verification email has been issued.',
      data: result,
    });
  }
);

export const login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const session = await authService.login(req.body, extractClientMeta(req));
  setAuthCookies(res, session.rawRefreshToken, session.refreshExpiresAt);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Signed in successfully.',
    data: formatSessionPayload(session),
  });
});

function extractRefreshToken(req: Request): string | undefined {
  const cookieToken = req.signedCookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  if (cookieToken) {
    return cookieToken;
  }
  const bodyToken = (req.body as { refreshToken?: unknown } | undefined)?.refreshToken;
  if (typeof bodyToken === 'string' && bodyToken.trim().length > 0) {
    return bodyToken.trim();
  }
  return undefined;
}

export const refresh = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const rawRefreshToken = extractRefreshToken(req);
  if (!rawRefreshToken) {
    throw new AppError(
      'Refresh session cookie is missing',
      HTTP_STATUS.UNAUTHORIZED,
      'REFRESH_COOKIE_MISSING'
    );
  }

  try {
    const session = await authService.refreshSession(rawRefreshToken, extractClientMeta(req));
    setAuthCookies(res, session.rawRefreshToken, session.refreshExpiresAt);

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Session refreshed successfully.',
      data: formatSessionPayload(session),
    });
  } catch (error) {
    clearAuthCookies(res);
    throw error;
  }
});

export const logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const rawRefreshToken = extractRefreshToken(req);
  await authService.logout(rawRefreshToken, extractClientMeta(req));
  clearAuthCookies(res);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Logged out successfully.',
    data: {},
  });
});

export const logoutAll = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  await authService.logoutAll(req.auth!.userId, extractClientMeta(req));
  clearAuthCookies(res);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'All active sessions have been revoked.',
    data: {},
  });
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  await authService.forgotPassword(req.body, extractClientMeta(req));

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'If an account with that email exists, a password reset link has been sent.',
    data: {},
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  await authService.resetPassword(req.body, extractClientMeta(req));
  clearAuthCookies(res);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Password reset successfully. Please sign in with your new password.',
    data: {},
  });
});

export const changePassword = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const currentRefreshToken = req.signedCookies?.[REFRESH_COOKIE_NAME] as string | undefined;
  await authService.changePassword(
    req.auth!.userId,
    req.body,
    currentRefreshToken,
    extractClientMeta(req)
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Password updated successfully.',
    data: {},
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const preferredRestaurantId = req.header('x-restaurant-id')?.trim() || req.auth!.tokenRestaurantId;
  const profile = await authService.getCurrentProfile(req.auth!.user, preferredRestaurantId);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    message: 'Authenticated user loaded.',
    data: profile,
  });
});

export const getDevEmailPreviews = asyncHandler(
  async (_req: Request, res: Response): Promise<void> => {
    if (env.IS_PRODUCTION || env.EMAIL.PROVIDER !== 'preview') {
      throw new AppError(
        'Route not found',
        HTTP_STATUS.NOT_FOUND,
        'ROUTE_NOT_FOUND'
      );
    }

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Recent development email previews',
      data: {
        previews: emailService.getRecentDevPreviews(),
      },
    });
  }
);
