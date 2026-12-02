import mongoose from 'mongoose';
import { env } from '../../config/env';
import { HTTP_STATUS } from '../../constants/httpStatus';
import { INVITE_POLICY, getPermissionsForRole } from '../../constants/permissions';
import { InvitableStaffRole, RestaurantRole } from '../../constants/roles';
import { RefreshSession } from '../../models/refreshSession.model';
import { Restaurant } from '../../models/restaurant.model';
import { RestaurantInvitation } from '../../models/restaurantInvitation.model';
import { RestaurantMembership } from '../../models/restaurantMembership.model';
import { IUser, User } from '../../models/user.model';
import { auditService } from '../../services/audit.service';
import { emailService } from '../../services/email.service';
import { AppError } from '../../utils/AppError';
import { generateOpaqueToken, hashToken, normalizeEmail } from '../../utils/crypto';
import { comparePassword, hashPassword } from '../../utils/password';
import { assertValidObjectId } from '../../utils/sanitize';
import { runInTransaction } from '../../utils/transaction';
import { RequestClientMeta, authService } from '../auth/auth.service';
import { passwordPolicySchema } from '../auth/auth.validation';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const staffService = {
  async listStaff(params: {
    restaurantId: string;
    page: number;
    limit: number;
    status?: string;
    role?: string;
    search?: string;
  }) {
    const filter: Record<string, unknown> = {
      restaurantId: new mongoose.Types.ObjectId(params.restaurantId),
    };
    if (params.status) filter.status = params.status;
    if (params.role) filter.role = params.role;

    const skip = (params.page - 1) * params.limit;

    const memberships = await RestaurantMembership.find(filter)
      .populate<{ userId: IUser | null }>('userId')
      .sort({ createdAt: -1 });

    const filtered = memberships.filter((m) => {
      if (!m.userId) return false;
      if (!params.search) return true;
      const q = params.search.toLowerCase();
      return (
        m.userId.name.toLowerCase().includes(q) ||
        m.userId.email.toLowerCase().includes(q) ||
        m.role.toLowerCase().includes(q)
      );
    });

    const total = filtered.length;
    const paged = filtered.slice(skip, skip + params.limit).map((m) => {
      const user = m.userId as IUser;
      return {
        id: m._id.toString(),
        userId: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        accountStatus: user.accountStatus,
        role: m.role,
        permissions: m.permissions,
        status: m.status,
        joinedAt: m.joinedAt,
        createdAt: m.createdAt,
      };
    });

    return {
      items: paged,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async createInvitation(params: {
    restaurantId: string;
    restaurantName: string;
    actorUser: IUser;
    actorRole: RestaurantRole;
    email: string;
    staffName?: string;
    role: InvitableStaffRole;
    message?: string;
    meta: RequestClientMeta;
  }) {
    const allowedInviteRoles = INVITE_POLICY[params.actorRole] ?? [];
    if (!allowedInviteRoles.includes(params.role)) {
      throw new AppError(
        `Your role (${params.actorRole}) is not permitted to invite ${params.role}`,
        HTTP_STATUS.FORBIDDEN,
        'INVITE_ROLE_FORBIDDEN'
      );
    }

    const normalized = normalizeEmail(params.email);
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);

    const existingUser = await User.findOne({ normalizedEmail: normalized });
    if (existingUser) {
      if (existingUser.isSuperAdmin) {
        throw new AppError(
          'Super Admin accounts cannot be invited as restaurant staff',
          HTTP_STATUS.BAD_REQUEST,
          'CANNOT_INVITE_SUPER_ADMIN'
        );
      }
      const existingMembership = await RestaurantMembership.findOne({
        userId: existingUser._id,
        restaurantId: restaurantObjectId,
        status: { $in: ['ACTIVE', 'SUSPENDED'] },
      });
      if (existingMembership) {
        throw new AppError(
          'This user already belongs to this restaurant',
          HTTP_STATUS.CONFLICT,
          'ALREADY_RESTAURANT_MEMBER'
        );
      }
    }

    // Expire stale pending invitations automatically
    await RestaurantInvitation.updateMany(
      {
        restaurantId: restaurantObjectId,
        normalizedEmail: normalized,
        status: 'PENDING',
        expiresAt: { $lte: new Date() },
      },
      { $set: { status: 'EXPIRED' } }
    );

    const duplicatePending = await RestaurantInvitation.findOne({
      restaurantId: restaurantObjectId,
      normalizedEmail: normalized,
      status: 'PENDING',
    });

    if (duplicatePending) {
      throw new AppError(
        'An active invitation is already pending for this email address',
        HTTP_STATUS.CONFLICT,
        'DUPLICATE_INVITATION'
      );
    }

    const rawToken = generateOpaqueToken(32);
    const invitation = await RestaurantInvitation.create({
      restaurantId: restaurantObjectId,
      email: params.email.trim(),
      normalizedEmail: normalized,
      staffName: params.staffName,
      role: params.role,
      message: params.message,
      tokenHash: hashToken(rawToken),
      invitedBy: params.actorUser._id,
      expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
      status: 'PENDING',
    });

    const emailResult = await emailService.sendStaffInvitation({
      to: invitation.email,
      staffName: invitation.staffName,
      restaurantName: params.restaurantName,
      role: invitation.role,
      inviterName: params.actorUser.name,
      rawToken,
      message: invitation.message,
    });

    await auditService.record({
      actorUserId: params.actorUser._id,
      restaurantId: restaurantObjectId,
      action: 'staff.invitation_created',
      targetType: 'RestaurantInvitation',
      targetId: invitation._id,
      metadata: {
        role: invitation.role,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      },
    });

    return {
      invitation: {
        id: invitation._id.toString(),
        email: invitation.email,
        staffName: invitation.staffName,
        role: invitation.role,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
      },
      emailDeliveryMode: emailResult.mode,
      ...(!env.IS_PRODUCTION && emailResult.preview
        ? { devEmailPreview: emailResult.preview }
        : {}),
    };
  },

  async listInvitations(params: {
    restaurantId: string;
    page: number;
    limit: number;
    status?: string;
  }) {
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);
    const filter: Record<string, unknown> = { restaurantId: restaurantObjectId };
    if (params.status) filter.status = params.status;

    const skip = (params.page - 1) * params.limit;
    const [items, total] = await Promise.all([
      RestaurantInvitation.find(filter)
        .populate<{ invitedBy: IUser | null }>('invitedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(params.limit),
      RestaurantInvitation.countDocuments(filter),
    ]);

    return {
      items: items.map((inv) => ({
        id: inv._id.toString(),
        email: inv.email,
        staffName: inv.staffName,
        role: inv.role,
        status: inv.status,
        message: inv.message,
        expiresAt: inv.expiresAt,
        acceptedAt: inv.acceptedAt,
        invitedBy: inv.invitedBy
          ? { id: inv.invitedBy._id.toString(), name: inv.invitedBy.name, email: inv.invitedBy.email }
          : null,
        createdAt: inv.createdAt,
      })),
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  },

  async inspectInvitation(rawToken: string) {
    const invitation = await RestaurantInvitation.findOne({
      tokenHash: hashToken(rawToken),
    }).populate('restaurantId', 'name slug status');

    if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt < new Date()) {
      throw new AppError(
        'This invitation is invalid, revoked, or expired',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_INVITATION_TOKEN'
      );
    }

    const existingUser = await User.findOne({ normalizedEmail: invitation.normalizedEmail });
    const restaurant = invitation.restaurantId as unknown as {
      _id: mongoose.Types.ObjectId;
      name: string;
      slug: string;
      status: string;
    };

    return {
      email: invitation.email,
      staffName: invitation.staffName,
      role: invitation.role,
      restaurantName: restaurant?.name ?? 'Restaurant',
      restaurantStatus: restaurant?.status ?? 'ACTIVE',
      existingAccount: Boolean(existingUser),
      expiresAt: invitation.expiresAt,
    };
  },

  async acceptInvitation(params: {
    token: string;
    name?: string;
    phone?: string;
    password?: string;
    authenticatedUser?: IUser;
    meta: RequestClientMeta;
  }) {
    const tokenHash = hashToken(params.token);
    const invitation = await RestaurantInvitation.findOne({ tokenHash });

    if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt < new Date()) {
      if (invitation && invitation.status === 'PENDING' && invitation.expiresAt < new Date()) {
        invitation.status = 'EXPIRED';
        await invitation.save();
      }
      throw new AppError(
        'Invitation token is invalid or has expired',
        HTTP_STATUS.BAD_REQUEST,
        'INVALID_INVITATION_TOKEN'
      );
    }

    const restaurant = await Restaurant.findById(invitation.restaurantId);
    if (!restaurant || restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'This restaurant is not currently active',
        HTTP_STATUS.FORBIDDEN,
        'RESTAURANT_UNAVAILABLE'
      );
    }

    const existingUser = await User.findOne({
      normalizedEmail: invitation.normalizedEmail,
    }).select('+passwordHash');

    let targetUser: IUser;

    if (existingUser) {
      if (existingUser.isSuperAdmin) {
        throw new AppError(
          'Super Admin accounts cannot accept restaurant staff invitations',
          HTTP_STATUS.FORBIDDEN,
          'FORBIDDEN'
        );
      }
      if (existingUser.accountStatus === 'SUSPENDED' || existingUser.accountStatus === 'DISABLED') {
        throw new AppError(
          'Your account is suspended or disabled',
          HTTP_STATUS.FORBIDDEN,
          'ACCOUNT_UNAVAILABLE'
        );
      }
      if (params.authenticatedUser) {
        if (!params.authenticatedUser._id.equals(existingUser._id)) {
          throw new AppError(
            'You are signed in with a different email than this invitation',
            HTTP_STATUS.FORBIDDEN,
            'INVITATION_EMAIL_MISMATCH'
          );
        }
      } else {
        if (!params.password) {
          throw new AppError(
            'An account with this email already exists. Please enter your password to accept.',
            HTTP_STATUS.UNAUTHORIZED,
            'PASSWORD_REQUIRED_FOR_EXISTING_ACCOUNT'
          );
        }
        const ok = await comparePassword(params.password, existingUser.passwordHash);
        if (!ok) {
          throw new AppError(
            'Invalid password for existing account',
            HTTP_STATUS.UNAUTHORIZED,
            'INVALID_CREDENTIALS'
          );
        }
      }

      if (!existingUser.emailVerified) {
        existingUser.emailVerified = true;
        if (existingUser.accountStatus === 'PENDING_VERIFICATION') {
          existingUser.accountStatus = 'ACTIVE';
        }
        await existingUser.save();
      }
      targetUser = existingUser;
    } else {
      if (!params.name || params.name.trim().length < 2) {
        throw new AppError(
          'Full name is required to create your staff account',
          HTTP_STATUS.BAD_REQUEST,
          'VALIDATION_ERROR'
        );
      }
      if (!params.password) {
        throw new AppError(
          'Password is required to create your staff account',
          HTTP_STATUS.BAD_REQUEST,
          'VALIDATION_ERROR'
        );
      }
      const policy = passwordPolicySchema.safeParse(params.password);
      if (!policy.success) {
        throw new AppError(
          policy.error.issues[0]?.message ?? 'Password does not meet security requirements',
          HTTP_STATUS.BAD_REQUEST,
          'WEAK_PASSWORD'
        );
      }

      const passwordHash = await hashPassword(params.password);
      const [created] = await User.create([
        {
          name: params.name.trim(),
          email: invitation.email,
          normalizedEmail: invitation.normalizedEmail,
          phone: params.phone?.trim(),
          passwordHash,
          emailVerified: true,
          accountStatus: 'ACTIVE',
          isSuperAdmin: false,
        },
      ]);
      targetUser = created;
    }

    const rolePermissions = getPermissionsForRole(invitation.role);

    await runInTransaction(async (session) => {
      const existingMembership = await RestaurantMembership.findOne({
        userId: targetUser._id,
        restaurantId: restaurant._id,
      }).session(session ?? null);

      if (existingMembership) {
        if (existingMembership.status === 'ACTIVE') {
          throw new AppError(
            'You are already an active member of this restaurant',
            HTTP_STATUS.CONFLICT,
            'ALREADY_RESTAURANT_MEMBER'
          );
        }
        existingMembership.role = invitation.role;
        existingMembership.permissions = rolePermissions;
        existingMembership.status = 'ACTIVE';
        existingMembership.invitedBy = invitation.invitedBy;
        existingMembership.joinedAt = new Date();
        await existingMembership.save(session ? { session } : undefined);
      } else {
        await RestaurantMembership.create(
          [
            {
              userId: targetUser._id,
              restaurantId: restaurant._id,
              role: invitation.role,
              permissions: rolePermissions,
              status: 'ACTIVE',
              invitedBy: invitation.invitedBy,
              joinedAt: new Date(),
            },
          ],
          session ? { session } : undefined
        );
      }

      invitation.status = 'ACCEPTED';
      invitation.acceptedAt = new Date();
      await invitation.save(session ? { session } : undefined);
    });

    const inviter = await User.findById(invitation.invitedBy);
    if (inviter) {
      await emailService.sendInvitationAcceptedNotification({
        to: inviter.email,
        ownerName: inviter.name,
        staffName: targetUser.name,
        restaurantName: restaurant.name,
        role: invitation.role,
      });
    }

    await auditService.record({
      actorUserId: targetUser._id,
      restaurantId: restaurant._id,
      action: 'staff.invitation_accepted',
      targetType: 'RestaurantInvitation',
      targetId: invitation._id,
      metadata: {
        role: invitation.role,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      },
    });

    const sessionResult = await authService.issueSessionForExistingUser(
      targetUser,
      restaurant._id.toString(),
      params.meta
    );

    return sessionResult;
  },

  async resendInvitation(params: {
    restaurantId: string;
    restaurantName: string;
    invitationId: string;
    actorUser: IUser;
    meta: RequestClientMeta;
  }) {
    const invitationObjectId = assertValidObjectId(params.invitationId, 'invitation ID');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);

    const invitation = await RestaurantInvitation.findOne({
      _id: invitationObjectId,
      restaurantId: restaurantObjectId,
    });

    if (!invitation) {
      throw new AppError('Invitation not found', HTTP_STATUS.NOT_FOUND, 'INVITATION_NOT_FOUND');
    }

    if (invitation.status !== 'PENDING') {
      throw new AppError(
        `Cannot resend an invitation with status ${invitation.status}`,
        HTTP_STATUS.BAD_REQUEST,
        'INVITATION_NOT_PENDING'
      );
    }

    const rawToken = generateOpaqueToken(32);
    invitation.tokenHash = hashToken(rawToken);
    invitation.expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    await invitation.save();

    const emailResult = await emailService.sendStaffInvitation({
      to: invitation.email,
      staffName: invitation.staffName,
      restaurantName: params.restaurantName,
      role: invitation.role,
      inviterName: params.actorUser.name,
      rawToken,
      message: invitation.message,
    });

    await auditService.record({
      actorUserId: params.actorUser._id,
      restaurantId: restaurantObjectId,
      action: 'staff.invitation_resent',
      targetType: 'RestaurantInvitation',
      targetId: invitation._id,
      metadata: { ipAddress: params.meta.ipAddress, userAgent: params.meta.userAgent },
    });

    return {
      invitationId: invitation._id.toString(),
      expiresAt: invitation.expiresAt,
      emailDeliveryMode: emailResult.mode,
      ...(!env.IS_PRODUCTION && emailResult.preview
        ? { devEmailPreview: emailResult.preview }
        : {}),
    };
  },

  async revokeInvitation(params: {
    restaurantId: string;
    invitationId: string;
    actorUserId: string;
    meta: RequestClientMeta;
  }) {
    const invitationObjectId = assertValidObjectId(params.invitationId, 'invitation ID');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);

    const invitation = await RestaurantInvitation.findOne({
      _id: invitationObjectId,
      restaurantId: restaurantObjectId,
    });

    if (!invitation) {
      throw new AppError('Invitation not found', HTTP_STATUS.NOT_FOUND, 'INVITATION_NOT_FOUND');
    }

    if (invitation.status !== 'PENDING') {
      throw new AppError(
        'Only pending invitations can be revoked',
        HTTP_STATUS.BAD_REQUEST,
        'INVITATION_NOT_PENDING'
      );
    }

    invitation.status = 'REVOKED';
    await invitation.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'staff.invitation_revoked',
      targetType: 'RestaurantInvitation',
      targetId: invitation._id,
      metadata: { ipAddress: params.meta.ipAddress, userAgent: params.meta.userAgent },
    });
  },

  async updateStaffRole(params: {
    restaurantId: string;
    membershipId: string;
    actorUserId: string;
    newRole: InvitableStaffRole;
    meta: RequestClientMeta;
  }) {
    const membershipObjectId = assertValidObjectId(params.membershipId, 'staff membership ID');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);

    const membership = await RestaurantMembership.findOne({
      _id: membershipObjectId,
      restaurantId: restaurantObjectId,
    });

    if (!membership) {
      throw new AppError(
        'Staff membership not found in this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'MEMBERSHIP_NOT_FOUND'
      );
    }

    if (membership.userId.toString() === params.actorUserId) {
      throw new AppError(
        'You cannot modify your own role',
        HTTP_STATUS.FORBIDDEN,
        'SELF_ROLE_MODIFICATION_FORBIDDEN'
      );
    }

    if (membership.role === 'OWNER') {
      throw new AppError(
        'Restaurant owner role cannot be reassigned via staff management',
        HTTP_STATUS.FORBIDDEN,
        'OWNER_ROLE_IMMUTABLE'
      );
    }

    const previousRole = membership.role;
    membership.role = params.newRole;
    membership.permissions = getPermissionsForRole(params.newRole);
    await membership.save();

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action: 'staff.role_changed',
      targetType: 'RestaurantMembership',
      targetId: membership._id,
      metadata: {
        previousRole,
        newRole: params.newRole,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      },
    });

    return membership;
  },

  async updateStaffStatus(params: {
    restaurantId: string;
    membershipId: string;
    actorUserId: string;
    status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
    meta: RequestClientMeta;
  }) {
    const membershipObjectId = assertValidObjectId(params.membershipId, 'staff membership ID');
    const restaurantObjectId = new mongoose.Types.ObjectId(params.restaurantId);

    const membership = await RestaurantMembership.findOne({
      _id: membershipObjectId,
      restaurantId: restaurantObjectId,
    });

    if (!membership) {
      throw new AppError(
        'Staff membership not found in this restaurant',
        HTTP_STATUS.NOT_FOUND,
        'MEMBERSHIP_NOT_FOUND'
      );
    }

    if (membership.userId.toString() === params.actorUserId) {
      throw new AppError(
        'You cannot suspend or remove your own membership',
        HTTP_STATUS.FORBIDDEN,
        'SELF_STATUS_MODIFICATION_FORBIDDEN'
      );
    }

    if (membership.role === 'OWNER') {
      throw new AppError(
        'Owner membership cannot be suspended via staff controls',
        HTTP_STATUS.FORBIDDEN,
        'OWNER_STATUS_IMMUTABLE'
      );
    }

    const previousStatus = membership.status;
    membership.status = params.status;
    await membership.save();

    if (params.status !== 'ACTIVE') {
      await RefreshSession.updateMany(
        {
          userId: membership.userId,
          activeRestaurantId: restaurantObjectId,
          revokedAt: { $exists: false },
        },
        { $set: { revokedAt: new Date(), revokedReason: 'MEMBERSHIP_SUSPENDED_OR_REMOVED' } }
      );
    }

    await auditService.record({
      actorUserId: params.actorUserId,
      restaurantId: restaurantObjectId,
      action:
        params.status === 'SUSPENDED'
          ? 'staff.membership_suspended'
          : 'staff.membership_status_updated',
      targetType: 'RestaurantMembership',
      targetId: membership._id,
      metadata: {
        previousStatus,
        newStatus: params.status,
        ipAddress: params.meta.ipAddress,
        userAgent: params.meta.userAgent,
      },
    });

    return membership;
  },
};
