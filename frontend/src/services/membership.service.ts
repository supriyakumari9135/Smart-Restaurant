import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import {
  AuthSessionPayload,
  RestaurantMembershipSummary,
  RestaurantProfile,
} from '@/types/auth';

export const membershipService = {
  async listMemberships(): Promise<RestaurantMembershipSummary[]> {
    const res = await apiClient.get<
      ApiResponse<{ memberships: RestaurantMembershipSummary[] }>
    >('/memberships');
    return res.data.data!.memberships;
  },

  async getActiveMembership(): Promise<{
    restaurant: RestaurantProfile;
    membership: RestaurantMembershipSummary;
  }> {
    const res = await apiClient.get<
      ApiResponse<{ restaurant: RestaurantProfile; membership: RestaurantMembershipSummary }>
    >('/memberships/active');
    return res.data.data!;
  },

  async switchMembership(restaurantId: string): Promise<AuthSessionPayload> {
    const res = await apiClient.post<ApiResponse<AuthSessionPayload>>('/memberships/switch', {
      restaurantId,
    });
    return res.data.data!;
  },
};
