import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import { AuthSessionPayload, RestaurantProfile } from '@/types/auth';

export interface CreateRestaurantPayload {
  name: string;
  email: string;
  phone: string;
  restaurantType: string;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  tableCount?: number;
  description?: string;
  logo?: string;
}

export interface OnboardingStatusResponse {
  emailVerified: boolean;
  hasRestaurant: boolean;
  onboardingStatus: 'INCOMPLETE' | 'COMPLETED';
  restaurant: RestaurantProfile | null;
}

export const onboardingService = {
  async getStatus(): Promise<OnboardingStatusResponse> {
    const res = await apiClient.get<ApiResponse<OnboardingStatusResponse>>(
      '/onboarding/status'
    );
    return res.data.data!;
  },

  async createRestaurant(
    payload: CreateRestaurantPayload
  ): Promise<AuthSessionPayload & { restaurant: RestaurantProfile }> {
    const res = await apiClient.post<
      ApiResponse<AuthSessionPayload & { restaurant: RestaurantProfile }>
    >('/onboarding/restaurant', payload);
    return res.data.data!;
  },

  async updateRestaurant(
    payload: Partial<CreateRestaurantPayload>
  ): Promise<{ restaurant: RestaurantProfile }> {
    const res = await apiClient.put<ApiResponse<{ restaurant: RestaurantProfile }>>(
      '/onboarding/restaurant',
      payload
    );
    return res.data.data!;
  },
};
