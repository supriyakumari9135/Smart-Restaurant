import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import {
  BillRecord,
  OnlineGatewayProvider,
  PaymentGatewayConfigStatus,
  PaymentProvider,
  PaymentRecord,
  PaymentStatus,
} from '@/types/operations';

interface PaymentsListResponse extends PaginatedApiResponse<PaymentRecord> {
  gatewayConfig?: PaymentGatewayConfigStatus;
}

export const billingService = {
  async listBills(params?: {
    paymentStatus?: PaymentStatus;
    status?: 'OPEN' | 'PAID' | 'VOID';
    tableId?: string;
    page?: number;
    limit?: number;
  }) {
    const res = await apiClient.get<PaginatedApiResponse<BillRecord>>('/billing/bills', { params });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async getBillById(billId: string): Promise<BillRecord> {
    const res = await apiClient.get<ApiResponse<BillRecord>>(`/billing/bills/${billId}`);
    return res.data.data!;
  },

  async generateBill(payload: {
    tableSessionId: string;
    discountAmount?: number;
    notes?: string;
  }): Promise<BillRecord> {
    const res = await apiClient.post<ApiResponse<BillRecord>>('/billing/bills/generate', payload);
    return res.data.data!;
  },

  async settleCashBill(
    billId: string,
    payload?: { amount?: number; discountAmount?: number; notes?: string }
  ): Promise<BillRecord> {
    const res = await apiClient.post<ApiResponse<BillRecord>>(
      `/billing/bills/${billId}/settle`,
      payload ?? {}
    );
    return res.data.data!;
  },

  async listPayments(params?: {
    provider?: PaymentProvider;
    status?: PaymentStatus;
    billId?: string;
    page?: number;
    limit?: number;
  }) {
    const res = await apiClient.get<PaymentsListResponse>('/payments', { params });
    return {
      items: res.data.data ?? [],
      gatewayConfig: res.data.gatewayConfig,
      meta: res.data.meta,
    };
  },

  async createPaymentIntent(payload: {
    billId: string;
    provider: OnlineGatewayProvider;
    idempotencyKey: string;
  }) {
    const res = await apiClient.post<
      ApiResponse<{
        payment: PaymentRecord;
        gateway: {
          provider: OnlineGatewayProvider;
          providerOrderId: string;
          keyIdOrAppId?: string;
          paymentSessionId?: string;
          amountMinor: number;
          currency: string;
        };
      }>
    >('/payments/create', payload);
    return res.data.data!;
  },

  async refundPayment(paymentId: string, payload: { amount?: number; reason: string }) {
    const res = await apiClient.post<ApiResponse<PaymentRecord>>(
      `/payments/${paymentId}/refund`,
      payload
    );
    return res.data.data!;
  },
};
