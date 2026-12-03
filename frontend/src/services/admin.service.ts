import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import { AuthUser } from '@/types/auth';
import { SubscriptionPlanRecord } from '@/types/operations';

export interface AdminDashboardData {
  metrics: {
    totalRestaurants: number;
    activeRestaurants: number;
    suspendedRestaurants: number;
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalMemberships: number;
  };
  recentAuditLogs: {
    _id: string;
    action: string;
    targetType: string;
    targetId?: string;
    timestamp: string;
  }[];
}

export interface AdminRestaurantItem {
  id: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  restaurantType: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  onboardingStatus: string;
  subscription: {
    plan: string;
    status: string;
  };
  owner?: { id: string; name: string; email: string } | null;
  createdAt: string;
}

export const adminService = {
  async getDashboard(): Promise<AdminDashboardData> {
    const res = await apiClient.get<ApiResponse<AdminDashboardData>>('/admin/dashboard');
    return res.data.data!;
  },

  async listRestaurants(params?: { page?: number; limit?: number; search?: string; status?: string }) {
    const res = await apiClient.get<PaginatedApiResponse<AdminRestaurantItem>>(
      '/admin/restaurants',
      { params }
    );
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async listUsers(params?: { page?: number; limit?: number; search?: string; status?: string }) {
    const res = await apiClient.get<PaginatedApiResponse<AuthUser>>('/admin/users', {
      params,
    });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async updateRestaurantStatus(
    restaurantId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE',
    reason?: string
  ): Promise<void> {
    await apiClient.patch(`/admin/restaurants/${restaurantId}/status`, { status, reason });
  },

  async updateUserStatus(
    userId: string,
    accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED',
    reason?: string
  ): Promise<void> {
    await apiClient.patch(`/admin/users/${userId}/status`, { accountStatus, reason });
  },

  async listPlans(): Promise<SubscriptionPlanRecord[]> {
    const res = await apiClient.get<ApiResponse<SubscriptionPlanRecord[]>>('/admin/plans');
    return res.data.data ?? [];
  },

  async upsertPlan(payload: Omit<SubscriptionPlanRecord, 'id'>): Promise<SubscriptionPlanRecord> {
    const res = await apiClient.post<ApiResponse<SubscriptionPlanRecord>>('/admin/plans', payload);
    return res.data.data!;
  },

  async updatePlan(
    planId: string,
    payload: Partial<Omit<SubscriptionPlanRecord, 'id'>>
  ): Promise<SubscriptionPlanRecord> {
    const res = await apiClient.patch<ApiResponse<SubscriptionPlanRecord>>(
      `/admin/plans/${planId}`,
      payload
    );
    return res.data.data!;
  },

  async listSubscriptions() {
    const res = await apiClient.get<
      ApiResponse<
        {
          id: string;
          restaurantId: { _id: string; name: string; slug: string; status: string } | string;
          planCode: string;
          billingCycle: string;
          status: string;
          startDate: string;
          endDate?: string;
          gracePeriodEndsAt?: string;
          notes?: string | null;
        }[]
      >
    >('/admin/subscriptions');
    return res.data.data ?? [];
  },

  async assignSubscription(payload: {
    restaurantId: string;
    planCode: 'TRIAL' | 'STARTER' | 'GROWTH' | 'ENTERPRISE';
    billingCycle: 'MONTHLY' | 'YEARLY';
    status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'GRACE_PERIOD' | 'CANCELLED' | 'EXPIRED';
    endDate?: string;
    gracePeriodDays?: number;
    notes?: string;
  }) {
    const res = await apiClient.post<ApiResponse<unknown>>('/admin/subscriptions/assign', payload);
    return res.data.data;
  },

  async listAuditLogs(params?: { page?: number; limit?: number; action?: string; restaurantId?: string }) {
    const res = await apiClient.get<
      PaginatedApiResponse<{
        _id: string;
        action: string;
        targetType: string;
        targetId?: string;
        timestamp: string;
        actorUserId?: { name?: string; email?: string; role?: string };
        restaurantId?: { name?: string; slug?: string };
        metadata?: Record<string, unknown>;
      }>
    >('/admin/audit-logs', { params });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async getPlatformSettings() {
    const res = await apiClient.get<
      ApiResponse<{
        defaultTrialDays: number;
        gracePeriodDays: number;
        maintenanceMode: boolean;
        supportEmail: string;
        allowSelfServiceRegistration: boolean;
      }>
    >('/admin/settings');
    return res.data.data!;
  },

  async updatePlatformSettings(payload: {
    defaultTrialDays?: number;
    gracePeriodDays?: number;
    maintenanceMode?: boolean;
    supportEmail?: string;
    allowSelfServiceRegistration?: boolean;
  }) {
    const res = await apiClient.put<ApiResponse<unknown>>('/admin/settings', payload);
    return res.data.data;
  },
};
