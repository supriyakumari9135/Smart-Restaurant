import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import { FullRestaurantProfile, RestaurantSettingsData } from '@/types/phase3';

export interface DeletionRequestRecord {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  reason?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  adminNote?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const restaurantService = {
  async getProfile(): Promise<FullRestaurantProfile> {
    const res = await apiClient.get<ApiResponse<{ restaurant: FullRestaurantProfile }>>(
      '/restaurants/profile'
    );
    return res.data.data!.restaurant;
  },

  async updateProfile(
    payload: Partial<{
      name: string;
      displayName: string;
      description: string;
      restaurantType: string;
      email: string;
      phone: string;
      website: string;
      logo: string;
      coverImage: string;
      operatingTimezone: string;
      address: FullRestaurantProfile['address'];
      businessInfo: FullRestaurantProfile['businessInfo'];
      operatingHours: FullRestaurantProfile['operatingHours'];
      branding: FullRestaurantProfile['branding'];
    }>
  ): Promise<FullRestaurantProfile> {
    const res = await apiClient.put<ApiResponse<{ restaurant: FullRestaurantProfile }>>(
      '/restaurants/profile',
      payload
    );
    return res.data.data!.restaurant;
  },

  async uploadBrandingMedia(payload: {
    assetType: 'logo' | 'cover';
    imageDataOrUrl: string;
  }): Promise<{
    restaurant: FullRestaurantProfile;
    upload: { url: string; storageMode: 'cloudinary' | 'placeholder' };
  }> {
    const res = await apiClient.post<
      ApiResponse<{
        restaurant: FullRestaurantProfile;
        upload: { url: string; storageMode: 'cloudinary' | 'placeholder' };
      }>
    >('/restaurants/branding/media', payload);
    return res.data.data!;
  },

  async getSettings(): Promise<RestaurantSettingsData> {
    const res = await apiClient.get<ApiResponse<{ settings: RestaurantSettingsData }>>(
      '/restaurants/settings'
    );
    return res.data.data!.settings;
  },

  async updateSettings(
    payload: Partial<Pick<RestaurantSettingsData, 'general' | 'dining' | 'qr' | 'notifications'>>
  ): Promise<RestaurantSettingsData> {
    const res = await apiClient.put<ApiResponse<{ settings: RestaurantSettingsData }>>(
      '/restaurants/settings',
      payload
    );
    return res.data.data!.settings;
  },

  async getDeletionRequest(): Promise<DeletionRequestRecord | null> {
    const res = await apiClient.get<ApiResponse<{ deletionRequest: DeletionRequestRecord | null }>>(
      '/restaurants/deletion-request'
    );
    return res.data.data?.deletionRequest ?? null;
  },

  async submitDeletionRequest(payload: {
    confirmText: string;
    reason?: string;
  }): Promise<DeletionRequestRecord> {
    const res = await apiClient.post<ApiResponse<{ deletionRequest: DeletionRequestRecord }>>(
      '/restaurants/deletion-request',
      payload
    );
    return res.data.data!.deletionRequest;
  },

  async cancelDeletionRequest(): Promise<DeletionRequestRecord> {
    const res = await apiClient.delete<ApiResponse<{ deletionRequest: DeletionRequestRecord }>>(
      '/restaurants/deletion-request'
    );
    return res.data.data!.deletionRequest;
  },
};
