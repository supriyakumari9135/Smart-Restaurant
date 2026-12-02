import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiErrorDetail, ApiResponse } from '@/types/api';

const DEFAULT_API_BASE_URL = 'http://localhost:5000/api/v1';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim() || DEFAULT_API_BASE_URL;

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
    return error.message;
  }

  if (error instanceof AxiosError) {
    const payload = error.response?.data as ApiResponse<unknown> | undefined;
    if (payload?.message) {
      return payload.message;
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out. Please try again.';
    }
    if (!error.response) {
      return 'Unable to reach Smart Restaurant OS server. Please check your connection.';
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected error occurred.';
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

apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // Phase 2+ hook: attach bearer access token from secure memory/session store if available
    return config;
  },
  (error: unknown) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    const statusCode = error.response?.status ?? 0;
    const payload = error.response?.data;
    const message = extractApiErrorMessage(error);
    const code = payload?.error?.code ?? (statusCode === 0 ? 'NETWORK_ERROR' : 'HTTP_ERROR');

    return Promise.reject(
      new ApiClientError(message, statusCode, code, payload?.error?.details)
    );
  }
);
