import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import { DietaryType, MenuPreviewPayload } from '@/types/phase4';
import {
  CustomerOrderSummary,
  PublicMenuDetailResponse,
  PublicQrOrderingContext,
} from '@/types/phase5';

export interface CreatePublicOrderPayload {
  qrToken: string;
  idempotencyKey: string;
  customerName?: string;
  customerPhone?: string;
  specialInstructions?: string;
  items: {
    menuItemId: string;
    variantId?: string;
    quantity: number;
    selectedAddons: {
      addonGroupId: string;
      optionIds: string[];
    }[];
    specialInstructions?: string;
  }[];
}

export const customerOrderService = {
  async resolveQrOrderingContext(
    restaurantSlug: string,
    qrToken: string
  ): Promise<PublicQrOrderingContext> {
    const response = await apiClient.get<ApiResponse<PublicQrOrderingContext>>(
      `/public/restaurants/${encodeURIComponent(restaurantSlug)}/qr/${encodeURIComponent(qrToken)}`
    );
    return response.data.data!;
  },

  async getPublicMenu(
    restaurantSlug: string,
    params?: {
      categoryId?: string;
      search?: string;
      dietaryType?: DietaryType | '';
      page?: number;
      limit?: number;
    }
  ): Promise<MenuPreviewPayload> {
    const response = await apiClient.get<ApiResponse<MenuPreviewPayload>>(
      `/public/restaurants/${encodeURIComponent(restaurantSlug)}/menu`,
      { params }
    );
    return response.data.data!;
  },

  async getPublicItemDetails(
    restaurantSlug: string,
    itemId: string
  ): Promise<PublicMenuDetailResponse> {
    const response = await apiClient.get<ApiResponse<PublicMenuDetailResponse>>(
      `/public/restaurants/${encodeURIComponent(restaurantSlug)}/menu/items/${encodeURIComponent(itemId)}`
    );
    return response.data.data!;
  },

  async createOrder(
    restaurantSlug: string,
    payload: CreatePublicOrderPayload
  ): Promise<CustomerOrderSummary> {
    const response = await apiClient.post<ApiResponse<CustomerOrderSummary>>(
      `/public/restaurants/${encodeURIComponent(restaurantSlug)}/orders`,
      payload
    );
    return response.data.data!;
  },

  async getOrderTracking(
    restaurantSlug: string,
    orderAccessToken: string
  ): Promise<CustomerOrderSummary> {
    const response = await apiClient.get<ApiResponse<CustomerOrderSummary>>(
      `/public/restaurants/${encodeURIComponent(restaurantSlug)}/orders/${encodeURIComponent(orderAccessToken)}`
    );
    return response.data.data!;
  },

  async submitOrderReview(
    restaurantSlug: string,
    orderAccessToken: string,
    payload: {
      customerName?: string;
      overallRating: number;
      comment?: string;
      itemRatings?: { menuItemId: string; rating: number }[];
    }
  ) {
    const response = await apiClient.post<ApiResponse<unknown>>(
      `/public/restaurants/${encodeURIComponent(restaurantSlug)}/orders/${encodeURIComponent(orderAccessToken)}/review`,
      payload
    );
    return response.data.data;
  },
};
