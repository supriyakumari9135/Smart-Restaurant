import crypto from 'crypto';
import mongoose from 'mongoose';
import { env } from '../../config/env';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { resolveEffectivePermissions } from '../../constants/permissions';
import { USER_ROLES, UserRole } from '../../constants/roles';
import { EmailVerificationToken } from '../../models/emailVerificationToken.model';
import { PasswordResetToken } from '../../models/passwordResetToken.model';
import { RefreshSession } from '../../models/refreshSession.model';
import { IRestaurant } from '../../models/restaurant.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { IUser, User } from '../../models/user.model';
import { auditService } from '../../services/audit.service';
import { emailService } from '../../services/email.service';
import { AppError } from '../../utils/AppError';
import { generateOpaqueToken, hashToken, normalizeEmail } from '../../utils/crypto';
import {
  parseDurationToMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../utils/jwt';
import { comparePassword, hashPassword } from '../../utils/password';
import { runInTransaction } from '../../utils/transaction';
import {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from './auth.validation';

export interface SerializedMembership {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantStatus: string;
  onboardingStatus: string;
  role: string;
  permissions: string[];
  status: string;
  joinedAt?: Date;
}

export interface SerializedUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  emailVerified: boolean;
  accountStatus: string;
  registrationTrackingId?: string;
  restaurantNameHint?: string;
  adminReviewStatus?: string;
  adminReviewNote?: string;
  reviewedAt?: Date;
  isSuperAdmin: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
}

export interface AuthSessionResult {
  accessToken: string;
  rawRefreshToken: string;
  refreshExpiresAt: Date;
  user: SerializedUser;
  memberships: SerializedMembership[];
  activeMembership: SerializedMembership | null;
  requiresRestaurantSelection: boolean;
  requiresOnboarding: boolean;
}

export interface RequestClientMeta {
  ipAddress?: string;
  userAgent?: string;
}

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export function serializeUser(user: IUser): SerializedUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone,
    avatar: user.avatar,
    emailVerified: user.emailVerified,
    accountStatus: user.accountStatus,
    registrationTrackingId: user.registrationTrackingId,
    restaurantNameHint: user.restaurantNameHint,
    adminReviewStatus: user.adminReviewStatus,
    adminReviewNote: user.adminReviewNote,
    reviewedAt: user.reviewedAt,
    isSuperAdmin: user.isSuperAdmin,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

function generateRegistrationTrackingId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `TRK-${y}${m}${d}-${suffix}`;
}

export async function loadActiveUserMemberships(
  userId: mongoose.Types.ObjectId
): Promise<SerializedMembership[]> {
  const memberships = await RestaurantMembership.find({
    userId,
    status: 'ACTIVE',
  }).populate<{ restaurantId: IRestaurant | null }>('restaurantId');

  return memberships
    .filter((m) => m.restaurantId !== null)
    .map((membership) => {
      const restaurant = membership.restaurantId as IRestaurant;
      return {
        id: membership._id.toString(),
        restaurantId: restaurant._id.toString(),
        restaurantName: restaurant.name,
        restaurantSlug: restaurant.slug,
        restaurantStatus: restaurant.status,
        onboardingStatus: restaurant.onboardingStatus,
        role: membership.role,
        permissions: resolveEffectivePermissions(membership.role, membership.permissions),
        status: membership.status,
        joinedAt: membership.joinedAt,
      };
    });
}

function selectActiveMembership(
  memberships: SerializedMembership[],
  preferredRestaurantId?: string
): {
  activeMembership: SerializedMembership | null;
  requiresRestaurantSelection: boolean;
} {
  const accessible = memberships.filter((m) => m.restaurantStatus === 'ACTIVE');

  if (preferredRestaurantId) {
    const match = accessible.find((m) => m.restaurantId === preferredRestaurantId);
    if (match) {
      return { activeMembership: match, requiresRestaurantSelection: false };
    }
  }

  if (accessible.length === 1) {
    return { activeMembership: accessible[0], requiresRestaurantSelection: false };
  }

  if (accessible.length > 1) {
    return { activeMembership: null, requiresRestaurantSelection: true };
  }

  return { activeMembership: null, requiresRestaurantSelection: false };
}

async function issueAuthSession(params: {
  user: IUser;
  familyId?: string;
  preferredRestaurantId?: string;
  meta: RequestClientMeta;
}): Promise<AuthSessionResult> {
  const memberships = params.user.isSuperAdmin
    ? []
    : await loadActiveUserMemberships(params.user._id);

  const { activeMembership, requiresRestaurantSelection } = params.user.isSuperAdmin
    ? { activeMembership: null, requiresRestaurantSelection: false }
    : selectActiveMembership(memberships, params.preferredRestaurantId);

  const effectiveRole: UserRole = params.user.isSuperAdmin
    ? USER_ROLES.SUPER_ADMIN
    : ((activeMembership?.role as UserRole | undefined) ?? USER_ROLES.OWNER);

  const accessToken = signAccessToken({
    sub: params.user._id.toString(),
    role: effectiveRole,
    isSuperAdmin: params.user.isSuperAdmin,
    restaurantId: activeMembership?.restaurantId,
    membershipId: activeMembership?.id,
  });

  const familyId = params.familyId ?? crypto.randomUUID();
  const tokenJti = generateOpaqueToken(16);
  const rawRefreshToken = signRefreshToken({
    sub: params.user._id.toString(),
    familyId,
    jti: tokenJti,
    activeRestaurantId: activeMembership?.restaurantId,
  });

  const refreshTtlMs = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
  const refreshExpiresAt = new Date(Date.now() + refreshTtlMs);

  await RefreshSession.create({
    userId: params.user._id,
    tokenHash: hashToken(rawRefreshToken),
    familyId,
    activeRestaurantId: activeMembership
      ? new mongoose.Types.ObjectId(activeMembership.restaurantId)
      : undefined,
    expiresAt: refreshExpiresAt,
    ipAddress: params.meta.ipAddress,
    userAgent: params.meta.userAgent,
  });

  const requiresOnboarding = !params.user.isSuperAdmin && memberships.length === 0;

  return {
    accessToken,
    rawRefreshToken,
    refreshExpiresAt,
    user: serializeUser(params.user),
    memberships,
    activeMembership,
    requiresRestaurantSelection,
    requiresOnboarding,
  };
}

export const authService = {
  async registerOwner(input: RegisterInput, meta: RequestClientMeta) {
    const emailNormalized = normalizeEmail(input.email);
    const existing = await User.findOne({ normalizedEmail: emailNormalized });
    if (existing) {
      throw new AppError(
        'An account with this email address already exists',
        HTTP_STATUS.CONFLICT,
        'EMAIL_ALREADY_EXISTS'
      );
    }

    const passwordHash = await hashPassword(input.password);
    const rawVerificationToken = generateOpaqueToken(32);
    const verificationTokenHash = hashToken(rawVerificationToken);
    const verificationExpiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
    const trackingId = generateRegistrationTrackingId();
    const restaurantNameHint = input.restaurantName?.trim() || undefined;

    const createdUser = await runInTransaction(async (session) => {
      const [user] = await User.create(
        [
          {
            name: input.name,
            email: input.email.trim(),
            normalizedEmail: emailNormalized,
            phone: input.phone.trim(),
            passwordHash,
            emailVerified: false,
            accountStatus: 'PENDING_VERIFICATION',
            registrationTrackingId: trackingId,
            restaurantNameHint,
            adminReviewStatus: 'UNDER_REVIEW',
            isSuperAdmin: false,
          },
        ],
        session ? { session } : undefined
      );

      await EmailVerificationToken.create(
        [
          {
            userId: user._id,
            tokenHash: verificationTokenHash,
            expiresAt: verificationExpiresAt,
          },
        ],
        session ? { session } : undefined
      );

      return user;
    });

    const emailResult = await emailService.sendEmailVerification({
      to: createdUser.email,
      name: createdUser.name,
      rawToken: rawVerificationToken,
    });

    await auditService.record({
      actorUserId: createdUser._id,
      action: 'user.registered',
      targetType: 'User',
      targetId: createdUser._id,
      metadata: {
        trackingId,
        restaurantNameHint,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
    });

    return {
      user: serializeUser(createdUser),
      trackingId,
      reviewStatus: 'UNDER_REVIEW' as const,
      emailDeliveryMode: emailResult.mode,
      ...(!env.IS_PRODUCTION && emailResult.preview
        ? { devEmailPreview: emailResult.preview }
        : {}),
    };
  },

  async verifyEmail(input: VerifyEmailInput, meta: RequestClientMeta) {
    const tokenHash = hashToken(input.token);

    const verifiedUser = await runInTransaction(async (session) => {
      const tokenRecord = await EmailVerificationToken.findOne({ tokenHash }).session(
        session ?? null
      );

      if (!tokenRecord || tokenRecord.usedAt || tokenRecord.expiresAt < new Date()) {
        throw new AppError(
          'Email verification link is invalid or has expired',
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_VERIFICATION_TOKEN'
        );
      }

      const user = await User.findById(tokenRecord.userId).session(session ?? null);
      if (!user) {
        throw new AppError(
          'Associated user account not found',
          HTTP_STATUS.NOT_FOUND,
          'USER_NOT_FOUND'
        );
      }

      if (user.accountStatus === 'SUSPENDED' || user.accountStatus === 'DISABLED') {
        throw new AppError(
          'Account cannot be verified in its current status',
          HTTP_STATUS.FORBIDDEN,
          'ACCOUNT_UNAVAILABLE'
        );
      }

      tokenRecord.usedAt = new Date();
      await tokenRecord.save(session ? { session } : undefined);

      user.emailVerified = true;
      user.adminReviewStatus = 'APPROVED';
      if (user.accountStatus === 'PENDING_VERIFICATION') {
        user.accountStatus = 'ACTIVE';
      }
      await user.save(session ? { session } : undefined);

      // Invalidate any older unused verification tokens for this user
      await EmailVerificationToken.updateMany(
        { userId: user._id, _id: { $ne: tokenRecord._id }, usedAt: { $exists: false } },
        { $set: { usedAt: new Date() } },
        session ? { session } : undefined
      );

      return user;
    });

    await emailService.sendWelcomeEmail({
      to: verifiedUser.email,
      name: verifiedUser.name,
    });

    await auditService.record({
      actorUserId: verifiedUser._id,
      action: 'user.email_verified',
      targetType: 'User',
      targetId: verifiedUser._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });

    const sessionResult = await issueAuthSession({
      user: verifiedUser,
      meta,
    });

    return sessionResult;
  },

  async resendVerification(input: ResendVerificationInput) {
    const emailNormalized = normalizeEmail(input.email);
    const user = await User.findOne({ normalizedEmail: emailNormalized });

    // Generic safe response to avoid enumerating accounts
    if (!user || user.emailVerified || user.accountStatus !== 'PENDING_VERIFICATION') {
      return { emailDeliveryMode: env.EMAIL.PROVIDER };
    }

    const rawToken = generateOpaqueToken(32);
    await EmailVerificationToken.create({
      userId: user._id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    });

    const emailResult = await emailService.sendEmailVerification({
      to: user.email,
      name: user.name,
      rawToken,
    });

    return {
      emailDeliveryMode: emailResult.mode,
      ...(!env.IS_PRODUCTION && emailResult.preview
        ? { devEmailPreview: emailResult.preview }
        : {}),
    };
  },

  async login(input: LoginInput, meta: RequestClientMeta): Promise<AuthSessionResult> {
    const emailNormalized = normalizeEmail(input.email);
    const user = await User.findOne({ normalizedEmail: emailNormalized }).select('+passwordHash');

    if (!user) {
      await auditService.record({
        action: 'auth.login_failed',
        targetType: 'User',
        metadata: { reason: 'user_not_found', ipAddress: meta.ipAddress, userAgent: meta.userAgent },
      });
      throw new AppError(
        'Invalid email or password',
        HTTP_STATUS.UNAUTHORIZED,
        'INVALID_CREDENTIALS'
      );
    }

    const isPasswordValid = await comparePassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      await auditService.record({
        actorUserId: user._id,
        action: 'auth.login_failed',
        targetType: 'User',
        targetId: user._id,
        metadata: { reason: 'wrong_password', ipAddress: meta.ipAddress, userAgent: meta.userAgent },
      });
      throw new AppError(
        'Invalid email or password',
        HTTP_STATUS.UNAUTHORIZED,
        'INVALID_CREDENTIALS'
      );
    }

    if (user.accountStatus === 'SUSPENDED') {
      throw new AppError(
        'Your account has been suspended. Please contact support.',
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_SUSPENDED'
      );
    }

    if (user.accountStatus === 'DISABLED') {
      throw new AppError('Your account is disabled.', HTTP_STATUS.FORBIDDEN, 'ACCOUNT_DISABLED');
    }

    if (user.accountStatus === 'REJECTED' || user.adminReviewStatus === 'REJECTED') {
      throw new AppError(
        `Your restaurant registration${user.registrationTrackingId ? ` (${user.registrationTrackingId})` : ''} was rejected by admin.${
          user.adminReviewNote ? ` Reason: ${user.adminReviewNote}` : ''
        }`,
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_REJECTED'
      );
    }

    if (!user.emailVerified || user.accountStatus === 'PENDING_VERIFICATION') {
      throw new AppError(
        `Your restaurant account is currently under admin review${
          user.registrationTrackingId ? ` (Tracking ID: ${user.registrationTrackingId})` : ''
        }. You can sign in once an administrator approves your request.`,
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_UNDER_REVIEW'
      );
    }

    user.lastLoginAt = new Date();
    await user.save();

    const sessionResult = await issueAuthSession({ user, meta });

    await auditService.record({
      actorUserId: user._id,
      restaurantId: sessionResult.activeMembership?.restaurantId,
      action: 'auth.login_succeeded',
      targetType: 'User',
      targetId: user._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });

    return sessionResult;
  },

  async refreshSession(
    rawRefreshToken: string,
    meta: RequestClientMeta
  ): Promise<AuthSessionResult> {
    let decoded;
    try {
      decoded = verifyRefreshToken(rawRefreshToken);
    } catch {
      throw new AppError(
        'Invalid or expired refresh session',
        HTTP_STATUS.UNAUTHORIZED,
        'INVALID_REFRESH_TOKEN'
      );
    }

    const tokenHash = hashToken(rawRefreshToken);
    const existingSession = await RefreshSession.findOne({ tokenHash });

    if (!existingSession) {
      // Unknown refresh token with valid signature -> revoke family defensively
      await RefreshSession.updateMany(
        { familyId: decoded.familyId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), revokedReason: 'UNKNOWN_TOKEN_IN_FAMILY' } }
      );
      throw new AppError(
        'Refresh session not recognized. Please sign in again.',
        HTTP_STATUS.UNAUTHORIZED,
        'REFRESH_SESSION_REVOKED'
      );
    }

    if (existingSession.revokedAt) {
      // Refresh token reuse detection -> revoke entire family immediately
      await RefreshSession.updateMany(
        { familyId: existingSession.familyId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), revokedReason: 'TOKEN_REUSE_DETECTED' } }
      );
      await auditService.record({
        actorUserId: existingSession.userId,
        action: 'auth.refresh_reuse_detected',
        targetType: 'RefreshSession',
        targetId: existingSession._id,
        metadata: {
          familyId: existingSession.familyId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
      });
      throw new AppError(
        'Session security violation detected. Please sign in again.',
        HTTP_STATUS.UNAUTHORIZED,
        'REFRESH_TOKEN_REUSED'
      );
    }

    if (existingSession.expiresAt < new Date()) {
      existingSession.revokedAt = new Date();
      existingSession.revokedReason = 'EXPIRED';
      await existingSession.save();
      throw new AppError(
        'Refresh session has expired. Please sign in again.',
        HTTP_STATUS.UNAUTHORIZED,
        'REFRESH_SESSION_EXPIRED'
      );
    }

    const user = await User.findById(existingSession.userId);
    if (!user || user.accountStatus !== 'ACTIVE' || !user.emailVerified) {
      existingSession.revokedAt = new Date();
      existingSession.revokedReason = 'ACCOUNT_INACTIVE';
      await existingSession.save();
      throw new AppError(
        'Account is not active. Please sign in again.',
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_INACTIVE'
      );
    }

    const nextSessionResult = await issueAuthSession({
      user,
      familyId: existingSession.familyId,
      preferredRestaurantId: existingSession.activeRestaurantId?.toString(),
      meta,
    });

    const newSessionDoc = await RefreshSession.findOne({
      tokenHash: hashToken(nextSessionResult.rawRefreshToken),
    });

    existingSession.revokedAt = new Date();
    existingSession.revokedReason = 'ROTATED';
    if (newSessionDoc) {
      existingSession.replacedBySessionId = newSessionDoc._id;
    }
    await existingSession.save();

    return nextSessionResult;
  },

  async logout(rawRefreshToken: string | undefined, meta: RequestClientMeta): Promise<void> {
    if (!rawRefreshToken) {
      return;
    }
    const tokenHash = hashToken(rawRefreshToken);
    const session = await RefreshSession.findOne({ tokenHash });
    if (session && !session.revokedAt) {
      session.revokedAt = new Date();
      session.revokedReason = 'USER_LOGOUT';
      await session.save();

      await auditService.record({
        actorUserId: session.userId,
        action: 'auth.logout',
        targetType: 'RefreshSession',
        targetId: session._id,
        metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
      });
    }
  },

  async logoutAll(userId: string, meta: RequestClientMeta): Promise<void> {
    const objectUserId = new mongoose.Types.ObjectId(userId);
    await RefreshSession.updateMany(
      { userId: objectUserId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date(), revokedReason: 'USER_LOGOUT_ALL' } }
    );

    await auditService.record({
      actorUserId: objectUserId,
      action: 'auth.logout_all',
      targetType: 'User',
      targetId: objectUserId,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });
  },

  async forgotPassword(input: ForgotPasswordInput, meta: RequestClientMeta): Promise<void> {
    const emailNormalized = normalizeEmail(input.email);
    const user = await User.findOne({ normalizedEmail: emailNormalized });

    if (!user || user.accountStatus === 'SUSPENDED' || user.accountStatus === 'DISABLED') {
      // Never disclose whether the email exists
      return;
    }

    const rawToken = generateOpaqueToken(32);
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    });

    await emailService.sendPasswordReset({
      to: user.email,
      name: user.name,
      rawToken,
    });

    await auditService.record({
      actorUserId: user._id,
      action: 'auth.password_reset_requested',
      targetType: 'User',
      targetId: user._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });
  },

  async resetPassword(input: ResetPasswordInput, meta: RequestClientMeta): Promise<void> {
    const tokenHash = hashToken(input.token);

    const updatedUser = await runInTransaction(async (session) => {
      const resetRecord = await PasswordResetToken.findOne({ tokenHash }).session(
        session ?? null
      );

      if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt < new Date()) {
        throw new AppError(
          'Password reset link is invalid or has expired',
          HTTP_STATUS.BAD_REQUEST,
          'INVALID_RESET_TOKEN'
        );
      }

      const user = await User.findById(resetRecord.userId).session(session ?? null);
      if (!user) {
        throw new AppError('User account not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
      }

      user.passwordHash = await hashPassword(input.password);
      await user.save(session ? { session } : undefined);

      resetRecord.usedAt = new Date();
      await resetRecord.save(session ? { session } : undefined);

      await PasswordResetToken.updateMany(
        { userId: user._id, _id: { $ne: resetRecord._id }, usedAt: { $exists: false } },
        { $set: { usedAt: new Date() } },
        session ? { session } : undefined
      );

      await RefreshSession.updateMany(
        { userId: user._id, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' } },
        session ? { session } : undefined
      );

      return user;
    });

    await auditService.record({
      actorUserId: updatedUser._id,
      action: 'auth.password_reset_completed',
      targetType: 'User',
      targetId: updatedUser._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });
  },

  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    currentRefreshToken: string | undefined,
    meta: RequestClientMeta
  ): Promise<void> {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user) {
      throw new AppError('User account not found', HTTP_STATUS.NOT_FOUND, 'USER_NOT_FOUND');
    }

    const matches = await comparePassword(input.currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError(
        'Current password is incorrect',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_CURRENT_PASSWORD'
      );
    }

    user.passwordHash = await hashPassword(input.newPassword);
    await user.save();

    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    await RefreshSession.updateMany(
      {
        userId: user._id,
        revokedAt: { $exists: false },
        ...(currentHash ? { tokenHash: { $ne: currentHash } } : {}),
      },
      { $set: { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' } }
    );

    await auditService.record({
      actorUserId: user._id,
      action: 'auth.password_changed',
      targetType: 'User',
      targetId: user._id,
      metadata: { ipAddress: meta.ipAddress, userAgent: meta.userAgent },
    });
  },

  async getCurrentProfile(user: IUser, preferredRestaurantId?: string) {
    const memberships = user.isSuperAdmin
      ? []
      : await loadActiveUserMemberships(user._id);
    const { activeMembership, requiresRestaurantSelection } = user.isSuperAdmin
      ? { activeMembership: null, requiresRestaurantSelection: false }
      : selectActiveMembership(memberships, preferredRestaurantId);

    return {
      user: serializeUser(user),
      memberships,
      activeMembership,
      requiresRestaurantSelection,
      requiresOnboarding: !user.isSuperAdmin && memberships.length === 0,
    };
  },

  async issueSessionForExistingUser(
    user: IUser,
    preferredRestaurantId: string | undefined,
    meta: RequestClientMeta
  ): Promise<AuthSessionResult> {
    return issueAuthSession({ user, preferredRestaurantId, meta });
  },

  async trackRegistrationStatus(query: { trackingId?: string; email?: string }) {
    const filter: Record<string, unknown> = { isSuperAdmin: { $ne: true } };
    if (query.trackingId) {
      filter.registrationTrackingId = query.trackingId.trim().toUpperCase();
    } else if (query.email) {
      filter.normalizedEmail = normalizeEmail(query.email);
    }

    const user = await User.findOne(filter).lean();
    if (!user) {
      throw new AppError(
        'No restaurant registration found with the provided Tracking ID or email address.',
        HTTP_STATUS.NOT_FOUND,
        'TRACKING_NOT_FOUND'
      );
    }

    const reviewStatus =
      user.adminReviewStatus ??
      (user.accountStatus === 'ACTIVE'
        ? 'APPROVED'
        : user.accountStatus === 'REJECTED'
          ? 'REJECTED'
          : 'UNDER_REVIEW');

    return {
      trackingId: user.registrationTrackingId ?? null,
      name: user.name,
      email: user.email,
      phone: user.phone ?? null,
      restaurantNameHint: user.restaurantNameHint ?? null,
      accountStatus: user.accountStatus,
      reviewStatus,
      reviewNote: user.adminReviewNote ?? null,
      submittedAt: user.createdAt,
      reviewedAt: user.reviewedAt ?? null,
      canLogin: user.accountStatus === 'ACTIVE' && Boolean(user.emailVerified),
    };
  },
};
