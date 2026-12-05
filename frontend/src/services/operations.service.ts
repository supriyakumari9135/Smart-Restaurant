import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import {
  BillRecord,
  NotificationRecord,
  OnlineGatewayProvider,
  PublicWifiData,
  RestaurantEntitlementsData,
  ReviewRecord,
  ReviewsSummary,
  ServiceRequestRecord,
  ServiceRequestStatus,
  ServiceRequestType,
  ServingQueueData,
  StaffTaskPriority,
  StaffTaskRecord,
  StaffTaskType,
  WifiSettingsData,
} from '@/types/operations';

interface ReviewsResponse extends PaginatedApiResponse<ReviewRecord> {
  summary?: ReviewsSummary;
}

interface NotificationsResponse extends ApiResponse<NotificationRecord[]> {
  unreadCount?: number;
}

export const operationsService = {
  // Staff Service Requests
  async listServiceRequests(params?: { status?: ServiceRequestStatus; requestType?: ServiceRequestType }) {
    const res = await apiClient.get<PaginatedApiResponse<ServiceRequestRecord>>('/service-requests', {
      params,
    });
    return res.data.data ?? [];
  },

  async acceptServiceRequest(id: string): Promise<ServiceRequestRecord> {
    const res = await apiClient.patch<ApiResponse<ServiceRequestRecord>>(
      `/service-requests/${id}/accept`,
      {}
    );
    return res.data.data!;
  },

  async startServiceRequest(id: string): Promise<ServiceRequestRecord> {
    const res = await apiClient.patch<ApiResponse<ServiceRequestRecord>>(
      `/service-requests/${id}/in-progress`,
      {}
    );
    return res.data.data!;
  },

  async completeServiceRequest(id: string): Promise<ServiceRequestRecord> {
    const res = await apiClient.patch<ApiResponse<ServiceRequestRecord>>(
      `/service-requests/${id}/complete`,
      {}
    );
    return res.data.data!;
  },

  // Waiter Serving Queue, Tasks, Table Cleaning & Assignments
  async getServingQueue(): Promise<ServingQueueData> {
    const res = await apiClient.get<ApiResponse<ServingQueueData>>('/staff/serving-queue');
    return res.data.data!;
  },

  async listStaffTasks(params?: { status?: ServiceRequestStatus; assignedToMe?: boolean }) {
    const res = await apiClient.get<ApiResponse<StaffTaskRecord[]>>('/staff/tasks', { params });
    return res.data.data ?? [];
  },

  async createStaffTask(payload: {
    taskType: StaffTaskType;
    title: string;
    description?: string;
    tableId?: string;
    assignedToUserId?: string;
    priority?: StaffTaskPriority;
  }): Promise<StaffTaskRecord> {
    const res = await apiClient.post<ApiResponse<StaffTaskRecord>>('/staff/tasks', payload);
    return res.data.data!;
  },

  async updateStaffTaskStatus(
    taskId: string,
    status: ServiceRequestStatus
  ): Promise<StaffTaskRecord> {
    const res = await apiClient.patch<ApiResponse<StaffTaskRecord>>(`/staff/tasks/${taskId}/status`, {
      status,
    });
    return res.data.data!;
  },

  async updateStaffAssignments(
    membershipId: string,
    payload: { assignedSectionIds: string[]; assignedTableIds: string[] }
  ) {
    const res = await apiClient.patch<ApiResponse<{ id: string }>>(
      `/staff/${membershipId}/assignments`,
      payload
    );
    return res.data.data!;
  },

  async markTableCleaned(tableId: string) {
    const res = await apiClient.post<ApiResponse<unknown>>(`/tables/${tableId}/mark-cleaned`);
    return res.data.data;
  },

  // Wi-Fi Settings
  async getWifiSettings(): Promise<WifiSettingsData> {
    const res = await apiClient.get<ApiResponse<WifiSettingsData>>('/wifi');
    return res.data.data!;
  },

  async upsertWifiSettings(payload: {
    networkName: string;
    password?: string;
    instructions?: string;
    isEnabled: boolean;
  }): Promise<WifiSettingsData> {
    const res = await apiClient.put<ApiResponse<WifiSettingsData>>('/wifi', payload);
    return res.data.data!;
  },

  // Reviews & Feedback
  async listReviews(params?: { rating?: number; page?: number; limit?: number }) {
    const res = await apiClient.get<ReviewsResponse>('/reviews', { params });
    return {
      items: res.data.data ?? [],
      summary: res.data.summary,
      meta: res.data.meta,
    };
  },

  async respondToReview(reviewId: string, text: string): Promise<ReviewRecord> {
    const res = await apiClient.patch<ApiResponse<ReviewRecord>>(`/reviews/${reviewId}/respond`, {
      text,
    });
    return res.data.data!;
  },

  // Notifications
  async listNotifications(unreadOnly = false) {
    const res = await apiClient.get<NotificationsResponse>('/notifications', {
      params: unreadOnly ? { unreadOnly: true } : undefined,
    });
    const rawData = res.data.data as unknown;
    type AlertItem = NonNullable<NotificationsResponse['data']>[number];
    const items = Array.isArray(rawData)
      ? (rawData as AlertItem[])
      : Array.isArray((rawData as { items?: AlertItem[] } | null)?.items)
        ? (rawData as { items: AlertItem[] }).items
        : [];
    const unreadCount =
      typeof res.data.unreadCount === 'number'
        ? res.data.unreadCount
        : ((rawData as { unreadCount?: number } | null)?.unreadCount ?? 0);
    return {
      items,
      unreadCount,
    };
  },

  async markNotificationRead(id: string) {
    await apiClient.patch(`/notifications/${id}/read`);
  },

  async markAllNotificationsRead() {
    await apiClient.post('/notifications/read-all');
  },

  // Restaurant Plan Entitlements
  async getRestaurantEntitlements(): Promise<RestaurantEntitlementsData> {
    const res = await apiClient.get<ApiResponse<RestaurantEntitlementsData>>(
      '/restaurants/entitlements'
    );
    return res.data.data!;
  },

  // Customer QR Portal Public Endpoints
  async createPublicServiceRequest(
    slug: string,
    payload: { qrToken: string; requestType: ServiceRequestType; description?: string }
  ): Promise<ServiceRequestRecord> {
    const res = await apiClient.post<ApiResponse<ServiceRequestRecord>>(
      `/public/restaurants/${slug}/service-requests`,
      payload
    );
    return res.data.data!;
  },

  async listPublicServiceRequests(slug: string, qrToken: string): Promise<ServiceRequestRecord[]> {
    const res = await apiClient.get<ApiResponse<ServiceRequestRecord[]>>(
      `/public/restaurants/${slug}/qr/${qrToken}/service-requests`
    );
    return res.data.data ?? [];
  },

  async getPublicWifi(slug: string, qrToken: string): Promise<PublicWifiData> {
    const res = await apiClient.get<ApiResponse<PublicWifiData>>(
      `/public/restaurants/${slug}/qr/${qrToken}/wifi`
    );
    return res.data.data!;
  },

  async getPublicBill(
    slug: string,
    qrToken: string
  ): Promise<{ sessionActive: boolean; bill: BillRecord | null }> {
    const res = await apiClient.get<
      ApiResponse<{ sessionActive: boolean; bill: BillRecord | null }>
    >(`/public/restaurants/${slug}/qr/${qrToken}/bill`);
    return res.data.data!;
  },

  async createPublicPaymentIntent(
    slug: string,
    qrToken: string,
    payload: { billId: string; provider: OnlineGatewayProvider; idempotencyKey: string }
  ) {
    const res = await apiClient.post<ApiResponse<unknown>>(
      `/public/restaurants/${slug}/qr/${qrToken}/payments/create`,
      payload
    );
    return res.data.data!;
  },

  async createPublicReview(
    slug: string,
    payload: {
      qrToken: string;
      customerName?: string;
      overallRating: number;
      foodRating?: number;
      serviceRating?: number;
      cleanlinessRating?: number;
      ambienceRating?: number;
      comment?: string;
    }
  ): Promise<ReviewRecord> {
    const res = await apiClient.post<ApiResponse<ReviewRecord>>(
      `/public/restaurants/${slug}/reviews`,
      payload
    );
    return res.data.data!;
  },
};
