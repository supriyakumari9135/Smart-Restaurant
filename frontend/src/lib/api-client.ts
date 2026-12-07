import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '@/stores/auth-store';
import { ApiErrorDetail, ApiResponse } from '@/types/api';
import { AuthSessionPayload } from '@/types/auth';

const DEFAULT_API_BASE_URL = 'https://www.restroonly.co.in/api/v1';

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_API_BASE_URL
).replace(/\/+$/, '');

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];

  constructor(
    message: string,
    statusCode = 500,
    code = 'API_ERROR',
    details?: ApiErrorDetail[]
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function extractApiErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.details && error.details.length > 0) {
      const detailMessages = error.details.map((d) => d.message).filter(Boolean);
      if (detailMessages.length > 0) {
        return detailMessages.join(' · ');
      }
    }
    return error.message;
  }

  if (error instanceof AxiosError) {
    const payload = error.response?.data as ApiResponse<unknown> | undefined;
    if (payload?.error?.details && payload.error.details.length > 0) {
      const detailMessages = payload.error.details.map((d) => d.message).filter(Boolean);
      if (detailMessages.length > 0) {
        return detailMessages.join(' · ');
      }
    }
    if (payload?.message) {
      return payload.message;
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out. Please try again.';
    }
    if (!error.response) {
      return 'Unable to reach Restroonly server. Please check your connection.';
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred.';
}

export function readCsrfCookie(): string | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith('sr_csrf_token='));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : undefined;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const SKIP_REFRESH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/verify-email',
  '/auth/forgot-password',
  '/auth/reset-password',
];

let refreshPromise: Promise<AuthSessionPayload | null> | null = null;

export async function performSingleFlightRefresh(): Promise<AuthSessionPayload | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        // Re-sync from localStorage in case another tab already rotated the refresh token
        useAuthStore.getState().hydrateFromStorage();
        const csrfToken = readCsrfCookie();
        const storedRefreshToken = useAuthStore.getState().refreshToken;
        const useCookies = Boolean(csrfToken) || !storedRefreshToken;
        const response = await axios.post<ApiResponse<AuthSessionPayload>>(
          `${API_BASE_URL}/auth/refresh`,
          storedRefreshToken ? { refreshToken: storedRefreshToken } : {},
          {
            withCredentials: useCookies,
            headers: {
              'Content-Type': 'application/json',
              ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
            },
          }
        );

        if (response.data.success && response.data.data) {
          useAuthStore.getState().setSession(response.data.data);
          return response.data.data;
        }
        return null;
      } catch (err) {
        const status = axios.isAxiosError(err) ? err.response?.status : undefined;
        if (status === 401 || status === 403) {
          useAuthStore.getState().clearSession();
        }
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const { accessToken, activeMembership } = useAuthStore.getState();

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    if (activeMembership?.restaurantId && !config.headers['X-Restaurant-Id']) {
      config.headers['X-Restaurant-Id'] = activeMembership.restaurantId;
    }

    const csrfToken = readCsrfCookie();
    if (csrfToken) {
      config.headers['X-CSRF-Token'] = csrfToken;
    }

    return config;
  },
  (error: unknown) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const statusCode = error.response?.status ?? 0;
    const requestUrl = originalRequest?.url ?? '';

    const shouldSkipRefresh = SKIP_REFRESH_PATHS.some((path) => requestUrl.includes(path));

    if (
      statusCode === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !shouldSkipRefresh &&
      useAuthStore.getState().isAuthenticated
    ) {
      originalRequest._retry = true;
      const refreshed = await performSingleFlightRefresh();
      if (refreshed?.accessToken) {
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return apiClient(originalRequest);
      }
      useAuthStore.getState().setSessionExpired(true);
    }

    const payload = error.response?.data;
    const message = extractApiErrorMessage(error);
    const code = payload?.error?.code ?? (statusCode === 0 ? 'NETWORK_ERROR' : 'HTTP_ERROR');

    return Promise.reject(
      new ApiClientError(message, statusCode, code, payload?.error?.details)
    );
  }
);
