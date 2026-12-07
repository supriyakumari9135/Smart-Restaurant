'use client';

import { create } from 'zustand';
import { Permission } from '@/constants/permissions';
import { USER_ROLES, UserRole } from '@/constants/roles';
import {
  AuthSessionPayload,
  AuthUser,
  RestaurantMembershipSummary,
} from '@/types/auth';

const AUTH_STORAGE_KEY = 'restroonly_auth_session_v1';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface PersistedAuthSession extends AuthSessionPayload {
  savedAt: number;
}

function readPersistedSession(): PersistedAuthSession | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedAuthSession>;
    if (!parsed || !parsed.accessToken || !parsed.user) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    const expiresAtMs = parsed.refreshExpiresAt
      ? new Date(parsed.refreshExpiresAt).getTime()
      : (parsed.savedAt ?? 0) + SEVEN_DAYS_MS;
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed as PersistedAuthSession;
  } catch {
    return null;
  }
}

function writePersistedSession(payload: AuthSessionPayload): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const record: PersistedAuthSession = {
      ...payload,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

function removePersistedSession(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  refreshExpiresAt: string | null;
  user: AuthUser | null;
  memberships: RestaurantMembershipSummary[];
  activeMembership: RestaurantMembershipSummary | null;
  requiresRestaurantSelection: boolean;
  requiresOnboarding: boolean;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  sessionExpired: boolean;

  setSession: (payload: AuthSessionPayload) => void;
  hydrateFromStorage: () => boolean;
  setBootstrapping: (bootstrapping: boolean) => void;
  setSessionExpired: (expired: boolean) => void;
  clearSession: () => void;
  getCurrentRole: () => UserRole | null;
  getCurrentPermissions: () => Permission[];
  hasPermission: (permission: Permission) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  refreshToken: null,
  refreshExpiresAt: null,
  user: null,
  memberships: [],
  activeMembership: null,
  requiresRestaurantSelection: false,
  requiresOnboarding: false,
  isAuthenticated: false,
  isBootstrapping: true,
  sessionExpired: false,

  setSession: (payload) => {
    const previousRefreshToken = get().refreshToken;
    const previousRefreshExpiresAt = get().refreshExpiresAt;
    const mergedPayload: AuthSessionPayload = {
      ...payload,
      refreshToken: payload.refreshToken ?? previousRefreshToken ?? undefined,
      refreshExpiresAt: payload.refreshExpiresAt ?? previousRefreshExpiresAt ?? undefined,
    };
    writePersistedSession(mergedPayload);
    set({
      accessToken: mergedPayload.accessToken,
      refreshToken: mergedPayload.refreshToken ?? null,
      refreshExpiresAt: mergedPayload.refreshExpiresAt ?? null,
      user: mergedPayload.user,
      memberships: mergedPayload.memberships,
      activeMembership: mergedPayload.activeMembership,
      requiresRestaurantSelection: mergedPayload.requiresRestaurantSelection,
      requiresOnboarding: mergedPayload.requiresOnboarding,
      isAuthenticated: true,
      isBootstrapping: false,
      sessionExpired: false,
    });
  },

  hydrateFromStorage: () => {
    const persisted = readPersistedSession();
    if (!persisted) {
      return false;
    }
    set({
      accessToken: persisted.accessToken,
      refreshToken: persisted.refreshToken ?? null,
      refreshExpiresAt: persisted.refreshExpiresAt ?? null,
      user: persisted.user,
      memberships: persisted.memberships,
      activeMembership: persisted.activeMembership,
      requiresRestaurantSelection: persisted.requiresRestaurantSelection,
      requiresOnboarding: persisted.requiresOnboarding,
      isAuthenticated: true,
      isBootstrapping: false,
      sessionExpired: false,
    });
    return true;
  },

  setBootstrapping: (isBootstrapping) => set({ isBootstrapping }),

  setSessionExpired: (sessionExpired) => set({ sessionExpired }),

  clearSession: () => {
    removePersistedSession();
    set({
      accessToken: null,
      refreshToken: null,
      refreshExpiresAt: null,
      user: null,
      memberships: [],
      activeMembership: null,
      requiresRestaurantSelection: false,
      requiresOnboarding: false,
      isAuthenticated: false,
      isBootstrapping: false,
    });
  },

  getCurrentRole: () => {
    const state = get();
    if (!state.user) return null;
    if (state.user.isSuperAdmin) return USER_ROLES.SUPER_ADMIN;
    return state.activeMembership?.role ?? null;
  },

  getCurrentPermissions: () => {
    const state = get();
    if (!state.user) return [];
    if (state.user.isSuperAdmin) {
      return [
        'admin:dashboard:read',
        'admin:restaurants:read',
        'admin:restaurants:manage',
        'admin:users:read',
        'admin:users:manage',
        'admin:settings:manage',
      ];
    }
    return state.activeMembership?.permissions ?? [];
  },

  hasPermission: (permission) => {
    return get().getCurrentPermissions().includes(permission);
  },
}));
