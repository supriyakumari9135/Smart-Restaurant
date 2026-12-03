import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import { KdsQueueData, KitchenPriority, StaffOrderRecord } from '@/types/operations';

export const kitchenService = {
  async getQueue(): Promise<KdsQueueData> {
    const res = await apiClient.get<ApiResponse<KdsQueueData>>('/kitchen/orders');
    return res.data.data!;
  },

  async acceptOrder(orderId: string): Promise<StaffOrderRecord> {
    const res = await apiClient.post<ApiResponse<StaffOrderRecord>>(`/kitchen/orders/${orderId}/accept`);
    return res.data.data!;
  },

  async startPreparation(orderId: string): Promise<StaffOrderRecord> {
    const res = await apiClient.post<ApiResponse<StaffOrderRecord>>(`/kitchen/orders/${orderId}/start`);
    return res.data.data!;
  },

  async markReady(orderId: string): Promise<StaffOrderRecord> {
    const res = await apiClient.post<ApiResponse<StaffOrderRecord>>(`/kitchen/orders/${orderId}/ready`);
    return res.data.data!;
  },

  async markDelayed(
    orderId: string,
    payload: { isDelayed: boolean; delayMinutes?: number; delayReason?: string }
  ): Promise<StaffOrderRecord> {
    const res = await apiClient.patch<ApiResponse<StaffOrderRecord>>(
      `/kitchen/orders/${orderId}/delay`,
      payload
    );
    return res.data.data!;
  },

  async setPriority(orderId: string, priority: KitchenPriority): Promise<StaffOrderRecord> {
    const res = await apiClient.patch<ApiResponse<StaffOrderRecord>>(
      `/kitchen/orders/${orderId}/priority`,
      { priority }
    );
    return res.data.data!;
  },

  async updateNotes(orderId: string, internalNotes: string): Promise<StaffOrderRecord> {
    const res = await apiClient.patch<ApiResponse<StaffOrderRecord>>(
      `/kitchen/orders/${orderId}/notes`,
      { internalNotes }
    );
    return res.data.data!;
  },
};
