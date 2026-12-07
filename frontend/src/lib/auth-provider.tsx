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

function isAccessTokenExpiringSoon(token: string | null, bufferSeconds = 60): boolean {
  if (!token) {
    return true;
  }
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) {
      return true;
    }
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json) as { exp?: number };
    if (typeof payload.exp !== 'number') {
      return true;
    }
    return payload.exp * 1000 <= Date.now() + bufferSeconds * 1000;
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const hasBootstrappedRef = React.useRef(false);

  React.useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== 'restroonly_auth_session_v1') {
        return;
      }
      if (!event.newValue) {
        useAuthStore.getState().clearSession();
        return;
      }
      useAuthStore.getState().hydrateFromStorage();
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  React.useEffect(() => {
    if (hasBootstrappedRef.current) {
      return;
    }
    hasBootstrappedRef.current = true;

    const bootstrapSession = async () => {
      const hydrated = useAuthStore.getState().hydrateFromStorage();
      const currentAccessToken = useAuthStore.getState().accessToken;
      if (hydrated && !isAccessTokenExpiringSoon(currentAccessToken)) {
        return;
      }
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
