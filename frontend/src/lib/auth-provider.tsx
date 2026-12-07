'use client';

import * as React from 'react';
import { APP_ROUTES } from '@/constants/routes';
import { USER_ROLES } from '@/constants/roles';
import { performSingleFlightRefresh } from '@/lib/api-client';
import { authService } from '@/services/auth.service';
import { useAuthStore } from '@/stores/auth-store';
import { AuthSessionPayload } from '@/types/auth';

export function resolvePostAuthRoute(
  session: Pick<
    AuthSessionPayload,
    'user' | 'activeMembership' | 'requiresRestaurantSelection' | 'requiresOnboarding'
  >
): string {
  if (session.user.isSuperAdmin) {
    return APP_ROUTES.SUPER_ADMIN_DASHBOARD;
  }

  if (session.requiresOnboarding) {
    return APP_ROUTES.ONBOARDING_RESTAURANT;
  }

  if (session.requiresRestaurantSelection || !session.activeMembership) {
    return APP_ROUTES.SELECT_RESTAURANT;
  }

  switch (session.activeMembership.role) {
    case USER_ROLES.OWNER:
    case USER_ROLES.MANAGER:
      return APP_ROUTES.OWNER_DASHBOARD;
    case USER_ROLES.KITCHEN:
      return APP_ROUTES.KITCHEN_DASHBOARD;
    case USER_ROLES.WAITER:
      return APP_ROUTES.STAFF_DASHBOARD;
    default:
      return APP_ROUTES.OWNER_DASHBOARD;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const hasBootstrappedRef = React.useRef(false);

  React.useEffect(() => {
    if (hasBootstrappedRef.current) {
      return;
    }
    hasBootstrappedRef.current = true;

    const bootstrapSession = async () => {
      const hydrated = useAuthStore.getState().hydrateFromStorage();
      try {
        await performSingleFlightRefresh();
      } finally {
        if (!hydrated) {
          useAuthStore.getState().setBootstrapping(false);
        }
      }
    };

    void bootstrapSession();
  }, []);

  return <>{children}</>;
}

export function useAuth() {
  const store = useAuthStore();

  const logout = React.useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      store.clearSession();
    }
  }, [store]);

  const logoutAll = React.useCallback(async () => {
    try {
      await authService.logoutAll();
    } finally {
      store.clearSession();
    }
  }, [store]);

  return {
    ...store,
    role: store.getCurrentRole(),
    permissions: store.getCurrentPermissions(),
    logout,
    logoutAll,
  };
}
