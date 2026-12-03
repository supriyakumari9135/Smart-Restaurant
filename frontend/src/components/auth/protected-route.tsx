'use client';

import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { LoadingState } from '@/components/common/loading-state';
import { Permission } from '@/constants/permissions';
import { UserRole } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';

function resolveLoginPortalForPath(pathname: string, requireSuperAdmin: boolean): string {
  if (requireSuperAdmin || pathname.startsWith('/super-admin')) {
    return APP_ROUTES.LOGIN_SUPER_ADMIN;
  }
  if (pathname.startsWith('/kitchen')) {
    return APP_ROUTES.LOGIN_KITCHEN;
  }
  if (pathname.startsWith('/staff')) {
    return APP_ROUTES.LOGIN_STAFF;
  }
  if (pathname.startsWith('/owner')) {
    return APP_ROUTES.LOGIN_OWNER;
  }
  return APP_ROUTES.LOGIN;
}

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
  requiredPermissions?: Permission[];
  requireActiveRestaurant?: boolean;
  requireSuperAdmin?: boolean;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermissions,
  requireActiveRestaurant = true,
  requireSuperAdmin = false,
}: ProtectedRouteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    isAuthenticated,
    isBootstrapping,
    user,
    activeMembership,
    requiresOnboarding,
    requiresRestaurantSelection,
    role,
    hasPermission,
  } = useAuth();

  React.useEffect(() => {
    if (isBootstrapping) {
      return;
    }

    if (!isAuthenticated || !user) {
      const portal = resolveLoginPortalForPath(pathname, requireSuperAdmin);
      const nextParam =
        pathname && !pathname.startsWith('/login')
          ? `?next=${encodeURIComponent(pathname)}`
          : '';
      router.replace(`${portal}${nextParam}`);
      return;
    }

    if (requireSuperAdmin && !user.isSuperAdmin) {
      router.replace(APP_ROUTES.UNAUTHORIZED);
      return;
    }

    if (!user.isSuperAdmin && requireActiveRestaurant) {
      if (requiresOnboarding) {
        router.replace(APP_ROUTES.ONBOARDING_RESTAURANT);
        return;
      }
      if (requiresRestaurantSelection || !activeMembership) {
        router.replace(APP_ROUTES.SELECT_RESTAURANT);
        return;
      }
    }

    if (allowedRoles && (!role || !allowedRoles.includes(role))) {
      router.replace(APP_ROUTES.UNAUTHORIZED);
      return;
    }

    if (
      requiredPermissions &&
      !requiredPermissions.every((permission) => hasPermission(permission))
    ) {
      router.replace(APP_ROUTES.UNAUTHORIZED);
    }
  }, [
    isBootstrapping,
    isAuthenticated,
    user,
    requireSuperAdmin,
    requireActiveRestaurant,
    requiresOnboarding,
    requiresRestaurantSelection,
    activeMembership,
    allowedRoles,
    requiredPermissions,
    role,
    hasPermission,
    pathname,
    router,
  ]);

  if (isBootstrapping) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <LoadingState label="Verifying your workspace session..." className="w-full max-w-md" />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return null;
  }

  if (requireSuperAdmin && !user.isSuperAdmin) {
    return null;
  }

  if (!user.isSuperAdmin && requireActiveRestaurant && (!activeMembership || requiresOnboarding)) {
    return null;
  }

  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    return null;
  }

  if (
    requiredPermissions &&
    !requiredPermissions.every((permission) => hasPermission(permission))
  ) {
    return null;
  }

  return <>{children}</>;
}
