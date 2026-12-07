import { apiClient, readCsrfCookie } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';
import { ApiResponse } from '@/types/api';
import {
  AuthSessionPayload,
  AuthUser,
  DevEmailPreview,
  RegistrationTrackingResult,
} from '@/types/auth';

export interface RegisterPayload {
  name: string;
  restaurantName?: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
  acceptTerms: true;
}

export interface RegisterResponseData {
  user: AuthUser;
  trackingId: string;
  reviewStatus: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  emailDeliveryMode: 'smtp' | 'preview';
  devEmailPreview?: DevEmailPreview;
}

export const authService = {
  async register(payload: RegisterPayload): Promise<RegisterResponseData> {
    const res = await apiClient.post<ApiResponse<RegisterResponseData>>(
      '/auth/register',
      payload
    );
    return res.data.data!;
  },

  async trackRegistrationStatus(params: {
    trackingId?: string;
    email?: string;
  }): Promise<RegistrationTrackingResult> {
    const res = await apiClient.get<ApiResponse<RegistrationTrackingResult>>(
      '/auth/registration-status',
      { params }
    );
    return res.data.data!;
  },

  async verifyEmail(token: string): Promise<AuthSessionPayload> {
    const res = await apiClient.post<ApiResponse<AuthSessionPayload>>('/auth/verify-email', {
      token,
    });
    return res.data.data!;
  },

  async resendVerification(email: string): Promise<{
    emailDeliveryMode: string;
    devEmailPreview?: DevEmailPreview;
  }> {
    const res = await apiClient.post<
      ApiResponse<{ emailDeliveryMode: string; devEmailPreview?: DevEmailPreview }>
    >('/auth/resend-verification', { email });
    return res.data.data!;
  },

  async login(payload: { email: string; password: string }): Promise<AuthSessionPayload> {
    const res = await apiClient.post<ApiResponse<AuthSessionPayload>>('/auth/login', payload);
    return res.data.data!;
  },

  async refresh(): Promise<AuthSessionPayload> {
    const refreshToken = useAuthStore.getState().refreshToken;
    const useCookies = Boolean(readCsrfCookie()) || !refreshToken;
    const res = await apiClient.post<ApiResponse<AuthSessionPayload>>(
      '/auth/refresh',
      refreshToken ? { refreshToken } : {},
      { withCredentials: useCookies }
    );
    return res.data.data!;
  },

  async logout(): Promise<void> {
    const refreshToken = useAuthStore.getState().refreshToken;
    const useCookies = Boolean(readCsrfCookie()) || !refreshToken;
    await apiClient.post(
      '/auth/logout',
      refreshToken ? { refreshToken } : {},
      { withCredentials: useCookies }
    );
  },

  async logoutAll(): Promise<void> {
    await apiClient.post('/auth/logout-all');
  },

  async forgotPassword(email: string): Promise<void> {
    await apiClient.post('/auth/forgot-password', { email });
  },

  async resetPassword(payload: {
    token: string;
    password: string;
    confirmPassword: string;
  }): Promise<void> {
    await apiClient.post('/auth/reset-password', payload);
  },

  async changePassword(payload: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<void> {
    await apiClient.post('/auth/change-password', payload);
  },

  async getMe(): Promise<Omit<AuthSessionPayload, 'accessToken'>> {
    const res = await apiClient.get<ApiResponse<Omit<AuthSessionPayload, 'accessToken'>>>(
      '/auth/me'
    );
    return res.data.data!;
  },
};
