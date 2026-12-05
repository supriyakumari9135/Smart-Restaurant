import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { verifyCsrfProtection } from '../../middleware/csrf.middleware';
import { authRateLimiter } from '../../middleware/rateLimiter';
import { validateRequest } from '../../middleware/validate';
import {
  changePassword,
  forgotPassword,
  getDevEmailPreviews,
  getMe,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  resendVerification,
  resetPassword,
  trackRegistrationStatus,
  verifyEmail,
} from './auth.controller';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  trackRegistrationStatusQuerySchema,
  verifyEmailSchema,
} from './auth.validation';

const authRouter = Router();

authRouter.post('/register', authRateLimiter, validateRequest({ body: registerSchema }), register);
authRouter.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), login);
authRouter.post('/refresh', verifyCsrfProtection, refresh);
authRouter.post('/logout', verifyCsrfProtection, logout);
authRouter.post('/logout-all', authenticate, verifyCsrfProtection, logoutAll);

authRouter.post(
  '/verify-email',
  authRateLimiter,
  validateRequest({ body: verifyEmailSchema }),
  verifyEmail
);
authRouter.post(
  '/resend-verification',
  authRateLimiter,
  validateRequest({ body: resendVerificationSchema }),
  resendVerification
);
authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  forgotPassword
);
authRouter.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({ body: resetPasswordSchema }),
  resetPassword
);
authRouter.post(
  '/change-password',
  authenticate,
  validateRequest({ body: changePasswordSchema }),
  changePassword
);

authRouter.get('/me', authenticate, getMe);
authRouter.get(
  '/registration-status',
  authRateLimiter,
  validateRequest({ query: trackRegistrationStatusQuerySchema }),
  trackRegistrationStatus
);
authRouter.get('/dev/email-previews', getDevEmailPreviews);

export { authRouter };
