'use client';

import { create } from 'zustand';
import { Permission } from '@/constants/permissions';
import { USER_ROLES, UserRole } from '@/constants/roles';
import {
  AuthSessionPayload,
  AuthUser,
  RestaurantMembershipSummary,
} from '@/types/auth';

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  memberships: RestaurantMembershipSummary[];
  activeMembership: RestaurantMembershipSummary | null;
  requiresRestaurantSelection: boolean;
  requiresOnboarding: boolean;
  isAuthenticated: boolean;
  isBootstrapping: boolean;
  sessionExpired: boolean;

  setSession: (payload: AuthSessionPayload) => void;
  setBootstrapping: (bootstrapping: boolean) => void;
  setSessionExpired: (expired: boolean) => void;
  clearSession: () => void;
  getCurrentRole: () => UserRole | null;
  getCurrentPermissions: () => Permission[];
  hasPermission: (permission: Permission) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  memberships: [],
  activeMembership: null,
  requiresRestaurantSelection: false,
  requiresOnboarding: false,
  isAuthenticated: false,
  isBootstrapping: true,
  sessionExpired: false,

  setSession: (payload) =>
    set({
      accessToken: payload.accessToken,
      user: payload.user,
      memberships: payload.memberships,
      activeMembership: payload.activeMembership,
      requiresRestaurantSelection: payload.requiresRestaurantSelection,
      requiresOnboarding: payload.requiresOnboarding,
      isAuthenticated: true,
      isBootstrapping: false,
      sessionExpired: false,
    }),

  setBootstrapping: (isBootstrapping) => set({ isBootstrapping }),

  setSessionExpired: (sessionExpired) => set({ sessionExpired }),

  clearSession: () =>
    set({
      accessToken: null,
      user: null,
      memberships: [],
      activeMembership: null,
      requiresRestaurantSelection: false,
      requiresOnboarding: false,
      isAuthenticated: false,
      isBootstrapping: false,
    }),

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
