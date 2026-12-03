import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import { OrderLifecycleStatus, StaffOrderRecord } from '@/types/operations';

export const ordersService = {
  async listOrders(params?: {
    status?: OrderLifecycleStatus;
    paymentStatus?: string;
    tableId?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const res = await apiClient.get<PaginatedApiResponse<StaffOrderRecord>>('/orders', {
      params,
    });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async getOrderById(orderId: string): Promise<StaffOrderRecord> {
    const res = await apiClient.get<ApiResponse<StaffOrderRecord>>(`/orders/${orderId}`);
    return res.data.data!;
  },

  async updateOrderStatus(
    orderId: string,
    payload: { status: OrderLifecycleStatus; note?: string; cancelReason?: string }
  ): Promise<StaffOrderRecord> {
    const res = await apiClient.patch<ApiResponse<StaffOrderRecord>>(
      `/orders/${orderId}/status`,
      payload
    );
    return res.data.data!;
  },
};
