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

  async getOwnerSubscription() {
    const res = await apiClient.get<
      ApiResponse<{
        subscription: {
          id: string;
          restaurantId: string;
          planCode: string;
          planName: string;
          amount: number;
          amountPaise: number;
          currency: string;
          billingDurationMonths: number;
          billingCycle: string;
          status: string;
          startDate: string;
          expiryDate?: string | null;
          nextRenewalDate?: string | null;
          trialStartDate?: string | null;
          trialEndDate?: string | null;
          trialRemainingDays: number;
          daysRemaining: number;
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
          autoRenew: boolean;
          notes?: string | null;
        };
        plans: {
          id: string;
          code: 'MONTHLY' | 'SIX_MONTHS';
          name: string;
          description?: string;
          amount: number;
          amountPaise: number;
          effectiveMonthlyAmount: number;
          billingDurationMonths: number;
          currency: string;
          isBestValue?: boolean;
          features: string[];
        }[];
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
        };
        bannerMessage: string | null;
        paymentHistory: {
          id: string;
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
        }[];
        paymentGatewayStatus: PaymentGatewayConfigStatus;
      }>
    >('/billing/subscription');
    return res.data.data!;
  },

  async createSubscriptionCheckout(payload: {
    planCode: 'MONTHLY' | 'SIX_MONTHS';
    provider?: OnlineGatewayProvider;
    idempotencyKey?: string;
  }) {
    const res = await apiClient.post<
      ApiResponse<{
        payment: {
          id: string;
          internalPaymentReference?: string | null;
          providerOrderId?: string | null;
          amount: number;
          currency: string;
        };
        gatewayOrder: {
          provider: OnlineGatewayProvider;
          providerOrderId: string;
          keyIdOrAppId?: string;
          paymentSessionId?: string;
          amountMinor: number;
          currency: string;
        };
      }>
    >('/subscriptions/checkout', {
      planCode: payload.planCode,
      provider: payload.provider ?? 'RAZORPAY',
      idempotencyKey: payload.idempotencyKey,
    });
    return res.data.data!;
  },

  async verifySubscriptionCheckout(payload: {
    provider?: OnlineGatewayProvider;
    providerOrderId: string;
    providerPaymentId: string;
    providerSignature: string;
  }) {
    const res = await apiClient.post<ApiResponse<unknown>>('/payments/verify', {
      provider: payload.provider ?? 'RAZORPAY',
      providerOrderId: payload.providerOrderId,
      providerPaymentId: payload.providerPaymentId,
      providerSignature: payload.providerSignature,
    });
    return res.data.data!;
  },

  async reconcileSubscriptionPayments() {
    const res = await apiClient.post<
      ApiResponse<{ checked: number; reconciled: number; failed: number; skippedUnconfigured?: boolean }>
    >('/subscriptions/reconcile');
    return res.data.data!;
  },

  async cancelOwnerSubscription(reason: string) {
    const res = await apiClient.post<ApiResponse<unknown>>('/billing/subscription/cancel', {
      reason,
    });
    return res.data.data!;
  },
};
