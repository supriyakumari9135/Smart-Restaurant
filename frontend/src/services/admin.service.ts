import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import { AuthUser } from '@/types/auth';
import { SubscriptionPlanRecord } from '@/types/operations';

export interface AdminDashboardData {
  range?: string;
  metrics: {
    totalRestaurants: number;
    activeRestaurants: number;
    suspendedRestaurants: number;
    pendingOnboardingRestaurants: number;
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalMemberships: number;
    activePaidSubscriptions: number;
    platformRevenue: number;
    totalOrders: number;
  };
  growthSeries: {
    monthKey: string;
    label: string;
    restaurants: number;
    users: number;
    revenue: number;
  }[];
  planDistribution: {
    planCode: 'TRIAL' | 'MONTHLY' | 'SIX_MONTHS' | 'STARTER' | 'GROWTH' | 'ENTERPRISE';
    count: number;
    percentage: number;
  }[];
  recentRestaurants: {
    id: string;
    name: string;
    slug: string;
    logo?: string | null;
    restaurantType: string;
    status: string;
    onboardingStatus: string;
    plan: string;
    ownerName: string;
    ownerEmail: string;
    createdAt: string;
  }[];
  recentAuditLogs: {
    _id: string;
    action: string;
    targetType: string;
    targetId?: string;
    timestamp: string;
    actorUserId?: { name?: string; email?: string } | null;
    restaurantId?: { name?: string; slug?: string } | null;
    metadata?: Record<string, unknown>;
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

export interface AdminPlatformAnalyticsData {
  range: '7d' | '30d' | '90d';
  topRestaurants: {
    restaurantId: string;
    name: string;
    slug: string;
    plan: string;
    orderCount: number;
    grossSales: number;
  }[];
  orderStatusBreakdown: { status: string; count: number }[];
  dailyRevenueSeries: { date: string; revenue: number; transactions: number }[];
  revenueByProvider: { provider: string; totalAmount: number; count: number }[];
}

export interface AdminSystemHealthData {
  overallStatus: 'HEALTHY' | 'DEGRADED';
  timestamp: string;
  runtime: {
    nodeVersion: string;
    environment: string;
    platform: string;
    cpuCores: number;
    uptimeSeconds: number;
    memory: {
      rssMb: number;
      heapUsedMb: number;
      heapTotalMb: number;
    };
  };
  database: {
    status: string;
    reachable: boolean;
    latencyMs: number | null;
  };
  realtime: {
    initialized: boolean;
    connectedSockets: number;
  };
  collections: {
    restaurants: number;
    users: number;
    orders: number;
    bills: number;
    payments: number;
    auditLogs: number;
  };
}

export const adminService = {
  async getDashboard(range: 'today' | '7d' | '30d' | '6m' | 'all' = '30d'): Promise<AdminDashboardData> {
    const res = await apiClient.get<ApiResponse<AdminDashboardData>>('/admin/dashboard', {
      params: { range },
    });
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

  async createRestaurant(payload: {
    name: string;
    email: string;
    phone: string;
    restaurantType: string;
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword?: string;
    planCode: 'TRIAL' | 'MONTHLY' | 'SIX_MONTHS';
  }) {
    const res = await apiClient.post<ApiResponse<unknown>>('/admin/restaurants', payload);
    return res.data.data;
  },

  async updateRestaurantOnboarding(
    restaurantId: string,
    payload: {
      onboardingStatus: 'COMPLETED' | 'INCOMPLETE';
      restaurantStatus?: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
      reason?: string;
    }
  ) {
    const res = await apiClient.patch<ApiResponse<unknown>>(
      `/admin/restaurants/${restaurantId}/onboarding`,
      payload
    );
    return res.data.data;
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
    accountStatus: 'ACTIVE' | 'SUSPENDED' | 'DISABLED' | 'REJECTED',
    reason?: string
  ): Promise<void> {
    await apiClient.patch(`/admin/users/${userId}/status`, { accountStatus, reason });
  },

  async reviewUserRegistration(
    userId: string,
    payload: { decision: 'APPROVE' | 'REJECT'; note?: string }
  ): Promise<AuthUser> {
    const res = await apiClient.patch<ApiResponse<AuthUser>>(
      `/admin/users/${userId}/review`,
      payload
    );
    return res.data.data!;
  },

  async listPlans(): Promise<SubscriptionPlanRecord[]> {
    const res = await apiClient.get<ApiResponse<SubscriptionPlanRecord[]>>('/admin/plans');
    return res.data.data ?? [];
  },

  async getPlansDashboard() {
    const res = await apiClient.get<
      ApiResponse<SubscriptionPlanRecord[]> & {
        meta?: {
          currency: string;
          comparison: {
            currency: string;
            monthlyPrice: number;
            sixMonthMonthlyTotal: number;
            sixMonthPrice: number;
            sixMonthEffectiveMonthly: number;
            savings: number;
          };
          freeTrialConfig: {
            enabled: boolean;
            durationDays: number;
            activeTrialCount: number;
            expiringSoonTrialCount: number;
            expiredTrialCount: number;
          };
        };
      }
    >('/admin/plans');
    return {
      plans: res.data.data ?? [],
      comparison: res.data.meta?.comparison,
      freeTrialConfig: res.data.meta?.freeTrialConfig,
    };
  },

  async getTrialConfig() {
    const res = await apiClient.get<
      ApiResponse<{
        enabled: boolean;
        durationDays: number;
        activeTrialCount: number;
        expiringSoonTrialCount: number;
        expiredTrialCount: number;
        updatedAt?: string;
      }>
    >('/admin/trial-config');
    return res.data.data!;
  },

  async updateTrialConfig(payload: { enabled?: boolean; durationDays?: number }) {
    const res = await apiClient.patch<
      ApiResponse<{
        enabled: boolean;
        durationDays: number;
        activeTrialCount: number;
        expiringSoonTrialCount: number;
        expiredTrialCount: number;
      }>
    >('/admin/trial-config', payload);
    return res.data.data!;
  },

  async upsertPlan(payload: Omit<SubscriptionPlanRecord, 'id'>): Promise<SubscriptionPlanRecord> {
    const res = await apiClient.post<ApiResponse<SubscriptionPlanRecord>>('/admin/plans', payload);
    return res.data.data!;
  },

  async updatePlan(
    planId: string,
    payload: {
      name?: string;
      description?: string;
      amount?: number;
      isActive?: boolean;
      features?: string[];
    }
  ): Promise<SubscriptionPlanRecord> {
    const res = await apiClient.patch<ApiResponse<SubscriptionPlanRecord>>(
      `/admin/plans/${planId}`,
      payload
    );
    return res.data.data!;
  },

  async listSubscriptions(params?: {
    status?: string;
    search?: string;
    expiringWithinDays?: number;
  }) {
    const res = await apiClient.get<
      ApiResponse<
        {
          id: string;
          restaurantId: { _id: string; name: string; slug: string; status: string } | string;
          planCode: string;
          planName?: string;
          amount?: number;
          amountPaise?: number;
          currency?: string;
          billingDurationMonths?: number;
          billingCycle: string;
          status: string;
          startDate: string;
          expiryDate?: string | null;
          endDate?: string | null;
          trialStartDate?: string | null;
          trialEndDate?: string | null;
          daysRemaining?: number;
          paymentReference?: string | null;
          lastPaymentAmount?: number | null;
          lastPaymentDate?: string | null;
          renewalHistory?: {
            internalPaymentReference?: string | null;
            provider?: string | null;
            providerOrderId?: string | null;
            providerPaymentId?: string | null;
            planCode: string;
            planName: string;
            amount: number;
            currency: string;
            startDate: string;
            expiryDate: string;
            activatedAt: string;
            source: string;
          }[];
          autoRenew?: boolean;
          notes?: string | null;
          updatedAt?: string;
        }[]
      >
    >('/admin/subscriptions', { params });
    return res.data.data ?? [];
  },

  async listSubscriptionPayments(params?: {
    page?: number;
    limit?: number;
    status?: string;
    planCode?: string;
    search?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    const res = await apiClient.get<
      PaginatedApiResponse<{
        id: string;
        restaurant?: { _id?: string; name?: string; slug?: string } | null;
        internalPaymentReference?: string | null;
        planCode: string;
        planName: string;
        billingDurationMonths: number;
        amount: number;
        amountPaise: number;
        currency: string;
        provider: string;
        providerOrderId?: string | null;
        providerPaymentId?: string | null;
        razorpayOrderId?: string | null;
        razorpayPaymentId?: string | null;
        status: string;
        verificationStatus?: string;
        failureReason?: string | null;
        paidAt?: string | null;
        createdAt: string;
      }> & {
        meta?: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
          totalCollectedInr?: number;
          totalCollectedPaise?: number;
          analytics?: {
            totalCollectedInr: number;
            totalCollectedPaise: number;
            monthlyRevenueInr: number;
            sixMonthRevenueInr: number;
            paidCount: number;
            pendingCount: number;
            failedCount: number;
            activePaidSubscriptionsCount: number;
            expiredSubscriptionsCount: number;
          };
        };
      }
    >('/admin/subscription-payments', { params });
    return { items: res.data.data ?? [], meta: res.data.meta };
  },

  async reconcileSubscriptionPayments(restaurantId?: string) {
    const res = await apiClient.post<
      ApiResponse<{ checked: number; reconciled: number; failed: number; skippedUnconfigured?: boolean }>
    >('/admin/subscription-payments/reconcile', restaurantId ? { restaurantId } : {});
    return res.data.data!;
  },

  async assignSubscription(payload: {
    restaurantId: string;
    planCode: 'MONTHLY' | 'SIX_MONTHS' | 'TRIAL';
    billingCycle?: 'MONTHLY' | 'SIX_MONTHS' | 'TRIAL';
    status: 'TRIALING' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'CANCELLED' | 'PAST_DUE';
    startDate?: string;
    endDate?: string;
    notes?: string;
  }) {
    const res = await apiClient.post<ApiResponse<unknown>>('/admin/subscriptions/assign', payload);
    return res.data.data;
  },

  async extendTrial(restaurantId: string, payload: { extraDays: number; reason: string }) {
    const res = await apiClient.post<ApiResponse<unknown>>(
      `/admin/subscriptions/${restaurantId}/extend-trial`,
      payload
    );
    return res.data.data;
  },

  async extendPaidSubscription(
    restaurantId: string,
    payload: { extraDays: number; reason: string }
  ) {
    const res = await apiClient.post<ApiResponse<unknown>>(
      `/admin/subscriptions/${restaurantId}/extend`,
      payload
    );
    return res.data.data;
  },

  async cancelSubscription(restaurantId: string, payload: { reason: string }) {
    const res = await apiClient.post<ApiResponse<unknown>>(
      `/admin/subscriptions/${restaurantId}/cancel`,
      payload
    );
    return res.data.data;
  },

  async getPlatformAnalytics(range: '7d' | '30d' | '90d' = '30d'): Promise<AdminPlatformAnalyticsData> {
    const res = await apiClient.get<ApiResponse<AdminPlatformAnalyticsData>>('/admin/analytics', {
      params: { range },
    });
    return res.data.data!;
  },

  async listInvoices(params?: { page?: number; limit?: number; paymentStatus?: string; status?: string }) {
    const res = await apiClient.get<
      PaginatedApiResponse<{
        id: string;
        billNumber: string;
        restaurant?: { name?: string; slug?: string };
        tableNumber: string;
        totalAmount: number;
        paidAmount: number;
        currency: string;
        status: string;
        paymentStatus: string;
        createdAt: string;
      }>
    >('/admin/invoices', { params });
    return { items: res.data.data ?? [], meta: res.data.meta };
  },

  async listPayments(params?: { page?: number; limit?: number; provider?: string; status?: string }) {
    const res = await apiClient.get<
      PaginatedApiResponse<{
        id: string;
        restaurant?: { name?: string; slug?: string };
        bill?: { billNumber?: string };
        provider: string;
        amount: number;
        refundedAmount: number;
        currency: string;
        status: string;
        createdAt: string;
      }>
    >('/admin/payments', { params });
    return { items: res.data.data ?? [], meta: res.data.meta };
  },

  async getRolesMatrix() {
    const res = await apiClient.get<
      ApiResponse<{
        allPermissions: string[];
        roles: {
          role: string;
          scope: string;
          description: string;
          activeAccounts: number;
          permissions: string[];
        }[];
      }>
    >('/admin/roles-matrix');
    return res.data.data!;
  },

  async getIntegrations() {
    const res = await apiClient.get<
      ApiResponse<{
        database: { name: string; status: string; configured: boolean };
        realtime: { name: string; initialized: boolean; connectedClients: number };
        mediaStorage: { name: string; configured: boolean; mode: string };
        emailDelivery: { name: string; provider: string; fromAddress: string; configured: boolean };
        payments: {
          cashEnabled: boolean;
          defaultOnlineProvider: string;
          providers: {
            RAZORPAY: { configured: boolean };
            CASHFREE: { configured: boolean };
          };
        };
      }>
    >('/admin/integrations');
    return res.data.data!;
  },

  async sendTestEmail(toEmail: string) {
    const res = await apiClient.post<ApiResponse<{ delivered: boolean; mode: string }>>(
      '/admin/integrations/test-email',
      { toEmail }
    );
    return res.data.data!;
  },

  async getNotificationsCenter() {
    const res = await apiClient.get<
      ApiResponse<{
        notifications: {
          _id: string;
          type: string;
          title: string;
          message: string;
          createdAt: string;
          restaurantId?: { name?: string; slug?: string };
        }[];
        devEmailPreviews: {
          to: string;
          subject: string;
          template: string;
          actionUrl?: string;
          createdAt: string;
        }[];
        emailProvider: string;
      }>
    >('/admin/notifications-center');
    return res.data.data!;
  },

  async getSystemHealth(): Promise<AdminSystemHealthData> {
    const res = await apiClient.get<ApiResponse<AdminSystemHealthData>>('/admin/system-health');
    return res.data.data!;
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

  async listDeletionRequests(status?: string) {
    const res = await apiClient.get<
      ApiResponse<
        {
          id: string;
          restaurantId: string;
          restaurantName: string;
          restaurantSlug: string;
          ownerId: string;
          ownerName: string;
          ownerEmail: string;
          reason?: string | null;
          status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
          adminNote?: string | null;
          reviewedAt?: string | null;
          deletionSummary?: Record<string, number> | null;
          createdAt: string;
        }[]
      >
    >('/admin/deletion-requests', { params: status ? { status } : undefined });
    return res.data.data ?? [];
  },

  async reviewDeletionRequest(
    requestId: string,
    payload: { decision: 'APPROVE' | 'REJECT'; note?: string }
  ) {
    const res = await apiClient.patch<ApiResponse<unknown>>(
      `/admin/deletion-requests/${requestId}/review`,
      payload
    );
    return res.data.data;
  },
};
