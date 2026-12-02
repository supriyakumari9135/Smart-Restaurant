import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import { AuthUser } from '@/types/auth';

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
};
