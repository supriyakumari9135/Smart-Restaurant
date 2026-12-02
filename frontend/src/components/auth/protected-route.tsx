'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';
import { LoadingState } from '@/components/common/loading-state';
import { Permission } from '@/constants/permissions';
import { UserRole } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { useAuth } from '@/lib/auth-provider';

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
      router.replace(APP_ROUTES.LOGIN);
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
