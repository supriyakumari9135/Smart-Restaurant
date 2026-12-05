import { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/httpStatus';
import { Permission, resolveEffectivePermissions } from '../constants/permissions';
import { USER_ROLES, UserRole } from '../constants/roles';
import { Restaurant } from '../models/restaurant.model';
import { RestaurantMembership } from '../models/restaurantMembership.model';
import { User } from '../models/user.model';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { verifyAccessToken } from '../utils/jwt';
import { assertValidObjectId } from '../utils/sanitize';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

/**
 * Verifies the Bearer JWT access token, loads the live user record,
 * and enforces account status checks on every protected request.
 */
export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    if (!token) {
      throw new AppError(
        'Authentication required',
        HTTP_STATUS.UNAUTHORIZED,
        'AUTHENTICATION_REQUIRED'
      );
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError(
        'Invalid or expired access token',
        HTTP_STATUS.UNAUTHORIZED,
        'INVALID_ACCESS_TOKEN'
      );
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(
        'Authenticated user account no longer exists',
        HTTP_STATUS.UNAUTHORIZED,
        'USER_NOT_FOUND'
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
      throw new AppError(
        'Your account is disabled.',
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_DISABLED'
      );
    }

    if (user.accountStatus === 'REJECTED' || user.adminReviewStatus === 'REJECTED') {
      throw new AppError(
        'Your account registration was declined by platform administration.',
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_REJECTED'
      );
    }

    if (!user.emailVerified || user.accountStatus === 'PENDING_VERIFICATION') {
      throw new AppError(
        'Account approval is required before accessing this resource',
        HTTP_STATUS.FORBIDDEN,
        'ACCOUNT_UNDER_REVIEW'
      );
    }

    req.auth = {
      userId: user._id.toString(),
      user,
      role: user.isSuperAdmin ? USER_ROLES.SUPER_ADMIN : payload.role,
      isSuperAdmin: user.isSuperAdmin,
      tokenRestaurantId: payload.restaurantId,
    };

    next();
  }
);

/**
 * Restricts platform administration routes exclusively to verified SUPER_ADMIN accounts.
 */
export const requireSuperAdmin = (req: Request, _res: Response, next: NextFunction): void => {
  if (!req.auth) {
    next(
      new AppError(
        'Authentication required',
        HTTP_STATUS.UNAUTHORIZED,
        'AUTHENTICATION_REQUIRED'
      )
    );
    return;
  }

  if (!req.auth.isSuperAdmin || req.auth.role !== USER_ROLES.SUPER_ADMIN) {
    next(
      new AppError(
        'Platform super administrator privileges required',
        HTTP_STATUS.FORBIDDEN,
        'SUPER_ADMIN_REQUIRED'
      )
    );
    return;
  }

  next();
};

/**
 * Resolves and validates multi-tenant restaurant context from the database.
 * Never trusts client-supplied restaurantId without verifying an ACTIVE membership
 * and an ACTIVE restaurant record.
 */
export const requireRestaurantMembership = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.auth) {
      throw new AppError(
        'Authentication required',
        HTTP_STATUS.UNAUTHORIZED,
        'AUTHENTICATION_REQUIRED'
      );
    }

    if (req.auth.isSuperAdmin) {
      throw new AppError(
        'Super Admin must use platform administration endpoints rather than tenant membership routes',
        HTTP_STATUS.FORBIDDEN,
        'TENANT_MEMBERSHIP_REQUIRED'
      );
    }

    const headerRestaurantId = req.header('x-restaurant-id')?.trim();
    const targetRestaurantId = headerRestaurantId || req.auth.tokenRestaurantId;

    if (!targetRestaurantId) {
      throw new AppError(
        'No active restaurant workspace selected',
        HTTP_STATUS.FORBIDDEN,
        'RESTAURANT_CONTEXT_REQUIRED'
      );
    }

    const restaurantObjectId = assertValidObjectId(targetRestaurantId, 'restaurant ID');

    // Also reject forged restaurantId mismatches in URL params if present
    if (req.params.restaurantId && req.params.restaurantId !== targetRestaurantId) {
      throw new AppError(
        'Access denied for the requested restaurant',
        HTTP_STATUS.FORBIDDEN,
        'CROSS_TENANT_ACCESS_DENIED'
      );
    }

    const membership = await RestaurantMembership.findOne({
      userId: req.auth.user._id,
      restaurantId: restaurantObjectId,
    });

    if (!membership || membership.status !== 'ACTIVE') {
      throw new AppError(
        'You do not have an active membership for this restaurant',
        HTTP_STATUS.FORBIDDEN,
        'MEMBERSHIP_INACTIVE_OR_MISSING'
      );
    }

    const restaurant = await Restaurant.findById(restaurantObjectId);
    if (!restaurant) {
      throw new AppError(
        'Restaurant workspace not found',
        HTTP_STATUS.NOT_FOUND,
        'RESTAURANT_NOT_FOUND'
      );
    }

    if (restaurant.status === 'SUSPENDED') {
      throw new AppError(
        'This restaurant account is currently suspended',
        HTTP_STATUS.FORBIDDEN,
        'RESTAURANT_SUSPENDED'
      );
    }

    if (restaurant.status !== 'ACTIVE') {
      throw new AppError(
        'This restaurant account is inactive',
        HTTP_STATUS.FORBIDDEN,
        'RESTAURANT_INACTIVE'
      );
    }

    const effectivePermissions = resolveEffectivePermissions(
      membership.role,
      membership.permissions,
      Boolean(membership.useCustomPermissions)
    );

    req.tenant = {
      restaurantId: restaurant._id.toString(),
      restaurant,
      membership,
      role: membership.role,
      permissions: effectivePermissions,
    };

    next();
  }
);

/**
 * Enforces role membership based on the server-resolved tenant role (or SUPER_ADMIN).
 */
export const requireRole =
  (...allowedRoles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(
        new AppError(
          'Authentication required',
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED'
        )
      );
      return;
    }

    const effectiveRole: UserRole = req.tenant?.role ?? req.auth.role;

    if (!allowedRoles.includes(effectiveRole)) {
      next(
        new AppError(
          'Your role does not have access to this resource',
          HTTP_STATUS.FORBIDDEN,
          'ROLE_FORBIDDEN'
        )
      );
      return;
    }

    next();
  };

/**
 * Enforces fine-grained permission checks derived exclusively from server-side
 * role definitions and verified membership records.
 */
export const requirePermission =
  (...requiredPermissions: Permission[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(
        new AppError(
          'Authentication required',
          HTTP_STATUS.UNAUTHORIZED,
          'AUTHENTICATION_REQUIRED'
        )
      );
      return;
    }

    const grantedPermissions = new Set<Permission>(
      req.tenant?.permissions ??
        (req.auth.isSuperAdmin
          ? resolveEffectivePermissions(USER_ROLES.SUPER_ADMIN)
          : [])
    );

    const hasAll = requiredPermissions.every((perm) => grantedPermissions.has(perm));
    if (!hasAll) {
      next(
        new AppError(
          'Insufficient permissions for this action',
          HTTP_STATUS.FORBIDDEN,
          'PERMISSION_DENIED'
        )
      );
      return;
    }

    next();
  };
