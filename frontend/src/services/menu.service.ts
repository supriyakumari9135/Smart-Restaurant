import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginationMeta } from '@/types/api';
import {
  AddonGroupItem,
  AddonOptionItem,
  AuthoritativeMenuAvailability,
  DietaryType,
  ItemAvailabilityStatus,
  MenuCategoryItem,
  MenuItemImage,
  MenuItemSummary,
  MenuItemType,
  MenuItemVariant,
  MenuPreviewPayload,
  MenuStats,
  RestaurantAvailabilityStatus,
  UploadedMenuImage,
} from '@/types/phase4';

export interface CreateCategoryPayload {
  name: string;
  slug?: string;
  description?: string;
  image?: string;
  icon?: string;
  displayOrder?: number;
  isActive?: boolean;
  isPublished?: boolean;
}

export type UpdateCategoryPayload = Partial<CreateCategoryPayload>;

export interface CreateMenuItemPayload {
  categoryId: string;
  subcategory?: string;
  name: string;
  slug?: string;
  shortDescription?: string;
  description?: string;
  images?: MenuItemImage[];
  primaryImage?: string;
  price: number;
  compareAtPrice?: number;
  itemType?: MenuItemType;
  dietaryType?: DietaryType;
  preparationTime?: number;
  calories?: number;
  servingSize?: string;
  isBestseller?: boolean;
  isFeatured?: boolean;
  isAvailable?: boolean;
  availabilityStatus?: ItemAvailabilityStatus;
  availabilityReason?: string;
  isPublished?: boolean;
  displayOrder?: number;
  tags?: string[];
  variants?: MenuItemVariant[];
  variantRequired?: boolean;
  addonGroupIds?: string[];
}

export type UpdateMenuItemPayload = Partial<CreateMenuItemPayload>;

export const menuService = {
  // ===== Categories =====
  async listCategories(params?: {
    search?: string;
    isActive?: boolean;
    isPublished?: boolean;
    page?: number;
    limit?: number;
  }): Promise<{ items: MenuCategoryItem[]; meta: PaginationMeta }> {
    const response = await apiClient.get<ApiResponse<MenuCategoryItem[]> & { meta: PaginationMeta }>(
      '/menu/categories',
      { params }
    );
    return {
      items: response.data.data ?? [],
      meta: response.data.meta ?? { page: 1, limit: 100, total: 0, totalPages: 1 },
    };
  },

  async createCategory(payload: CreateCategoryPayload): Promise<MenuCategoryItem> {
    const response = await apiClient.post<ApiResponse<MenuCategoryItem>>('/menu/categories', payload);
    return response.data.data!;
  },

  async updateCategory(id: string, payload: UpdateCategoryPayload): Promise<MenuCategoryItem> {
    const response = await apiClient.put<ApiResponse<MenuCategoryItem>>(
      `/menu/categories/${id}`,
      payload
    );
    return response.data.data!;
  },

  async updateCategoryStatus(
    id: string,
    payload: { isActive?: boolean; isPublished?: boolean }
  ): Promise<MenuCategoryItem> {
    const response = await apiClient.patch<ApiResponse<MenuCategoryItem>>(
      `/menu/categories/${id}/status`,
      payload
    );
    return response.data.data!;
  },

  async reorderCategories(orderedIds: string[]): Promise<MenuCategoryItem[]> {
    const response = await apiClient.patch<ApiResponse<MenuCategoryItem[]>>(
      '/menu/categories/reorder',
      { orderedIds }
    );
    return response.data.data ?? [];
  },

  async deleteCategory(
    id: string,
    options?: { reassignCategoryId?: string; archiveItems?: boolean }
  ): Promise<{ deletedId: string; affectedItems: number }> {
    const response = await apiClient.delete<
      ApiResponse<{ deletedId: string; affectedItems: number }>
    >(`/menu/categories/${id}`, {
      params: options,
    });
    return response.data.data!;
  },

  // ===== Food Items =====
  async listItems(params?: {
    search?: string;
    categoryId?: string;
    dietaryType?: DietaryType | '';
    itemType?: MenuItemType | '';
    availabilityStatus?: ItemAvailabilityStatus | '';
    isPublished?: boolean;
    sort?: 'displayOrder' | 'price_asc' | 'price_desc' | 'popularity' | 'newest';
    page?: number;
    limit?: number;
  }): Promise<{ items: MenuItemSummary[]; stats: MenuStats; meta: PaginationMeta }> {
    const response = await apiClient.get<
      ApiResponse<{ items: MenuItemSummary[]; stats: MenuStats }> & { meta: PaginationMeta }
    >('/menu/items', { params });
    return {
      items: response.data.data?.items ?? [],
      stats: response.data.data?.stats ?? {
        totalItems: 0,
        publishedItems: 0,
        availableItems: 0,
        soldOutItems: 0,
        bestsellers: 0,
        totalCategories: 0,
      },
      meta: response.data.meta ?? { page: 1, limit: 50, total: 0, totalPages: 1 },
    };
  },

  async getItemById(id: string): Promise<MenuItemSummary> {
    const response = await apiClient.get<ApiResponse<MenuItemSummary>>(`/menu/items/${id}`);
    return response.data.data!;
  },

  async createItem(payload: CreateMenuItemPayload): Promise<MenuItemSummary> {
    const response = await apiClient.post<ApiResponse<MenuItemSummary>>('/menu/items', payload);
    return response.data.data!;
  },

  async updateItem(id: string, payload: UpdateMenuItemPayload): Promise<MenuItemSummary> {
    const response = await apiClient.put<ApiResponse<MenuItemSummary>>(`/menu/items/${id}`, payload);
    return response.data.data!;
  },

  async deleteItem(id: string): Promise<{ deletedId: string }> {
    const response = await apiClient.delete<ApiResponse<{ deletedId: string }>>(`/menu/items/${id}`);
    return response.data.data!;
  },

  async duplicateItem(id: string): Promise<MenuItemSummary> {
    const response = await apiClient.post<ApiResponse<MenuItemSummary>>(
      `/menu/items/${id}/duplicate`
    );
    return response.data.data!;
  },

  async updateItemAvailability(
    id: string,
    payload: { status: ItemAvailabilityStatus; reason?: string }
  ): Promise<MenuItemSummary> {
    const response = await apiClient.patch<ApiResponse<MenuItemSummary>>(
      `/menu/items/${id}/availability`,
      payload
    );
    return response.data.data!;
  },

  async updateItemPublish(id: string, value: boolean): Promise<MenuItemSummary> {
    const response = await apiClient.patch<ApiResponse<MenuItemSummary>>(
      `/menu/items/${id}/publish`,
      { value }
    );
    return response.data.data!;
  },

  async updateItemFeatured(id: string, value: boolean): Promise<MenuItemSummary> {
    const response = await apiClient.patch<ApiResponse<MenuItemSummary>>(
      `/menu/items/${id}/featured`,
      { value }
    );
    return response.data.data!;
  },

  async updateItemBestseller(id: string, value: boolean): Promise<MenuItemSummary> {
    const response = await apiClient.patch<ApiResponse<MenuItemSummary>>(
      `/menu/items/${id}/bestseller`,
      { value }
    );
    return response.data.data!;
  },

  // ===== Food Images =====
  async uploadMenuImage(
    file: File,
    folder: 'items' | 'categories' = 'items',
    onProgress?: (percent: number) => void
  ): Promise<UploadedMenuImage> {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('folder', folder);

    const response = await apiClient.post<ApiResponse<UploadedMenuImage>>(
      '/menu/images/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            onProgress(Math.round((progressEvent.loaded * 100) / progressEvent.total));
          }
        },
      }
    );
    return response.data.data!;
  },

  async deleteMenuImage(imageId: string): Promise<void> {
    await apiClient.delete(`/menu/images/${imageId}`);
  },

  // ===== Addon Groups & Options =====
  async listAddonGroups(): Promise<AddonGroupItem[]> {
    const response = await apiClient.get<ApiResponse<AddonGroupItem[]>>('/menu/addon-groups');
    return response.data.data ?? [];
  },

  async createAddonGroup(payload: {
    name: string;
    description?: string;
    selectionType: 'SINGLE' | 'MULTIPLE';
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
    isActive: boolean;
    displayOrder?: number;
  }): Promise<AddonGroupItem> {
    const response = await apiClient.post<ApiResponse<AddonGroupItem>>(
      '/menu/addon-groups',
      payload
    );
    return response.data.data!;
  },

  async updateAddonGroup(
    id: string,
    payload: Partial<{
      name: string;
      description?: string;
      selectionType: 'SINGLE' | 'MULTIPLE';
      minSelections: number;
      maxSelections: number;
      isRequired: boolean;
      isActive: boolean;
      displayOrder: number;
    }>
  ): Promise<AddonGroupItem> {
    const response = await apiClient.put<ApiResponse<AddonGroupItem>>(
      `/menu/addon-groups/${id}`,
      payload
    );
    return response.data.data!;
  },

  async deleteAddonGroup(id: string): Promise<void> {
    await apiClient.delete(`/menu/addon-groups/${id}`);
  },

  async createAddonOption(
    groupId: string,
    payload: {
      name: string;
      description?: string;
      price: number;
      isAvailable: boolean;
      displayOrder?: number;
    }
  ): Promise<AddonOptionItem> {
    const response = await apiClient.post<ApiResponse<AddonOptionItem>>(
      `/menu/addon-groups/${groupId}/options`,
      payload
    );
    return response.data.data!;
  },

  async updateAddonOption(
    groupId: string,
    optionId: string,
    payload: Partial<{
      name: string;
      description?: string;
      price: number;
      isAvailable: boolean;
      displayOrder: number;
    }>
  ): Promise<AddonOptionItem> {
    const response = await apiClient.put<ApiResponse<AddonOptionItem>>(
      `/menu/addon-groups/${groupId}/options/${optionId}`,
      payload
    );
    return response.data.data!;
  },

  async deleteAddonOption(groupId: string, optionId: string): Promise<void> {
    await apiClient.delete(`/menu/addon-groups/${groupId}/options/${optionId}`);
  },

  // ===== Menu Settings & Availability =====
  async getMenuSettings(): Promise<AuthoritativeMenuAvailability> {
    const response = await apiClient.get<ApiResponse<AuthoritativeMenuAvailability>>('/menu/settings');
    return response.data.data!;
  },

  async updateMenuSettings(
    payload: Partial<{
      restaurantStatus: RestaurantAvailabilityStatus;
      ordersPaused: boolean;
      pauseReason?: string;
      busyMode: boolean;
      dineInEnabled: boolean;
      menuPublished: boolean;
      defaultPreparationTime: number;
      busyModePrepAdjustment: number;
      customPrepAdjustment: number;
      respectOperatingHours: boolean;
      showSoldOutItemsInPublicMenu: boolean;
    }>
  ): Promise<AuthoritativeMenuAvailability> {
    const response = await apiClient.put<ApiResponse<AuthoritativeMenuAvailability>>(
      '/menu/settings',
      payload
    );
    return response.data.data!;
  },

  async toggleRestaurantStatus(
    restaurantStatus: RestaurantAvailabilityStatus
  ): Promise<AuthoritativeMenuAvailability> {
    const response = await apiClient.patch<ApiResponse<AuthoritativeMenuAvailability>>(
      '/menu/settings/restaurant-status',
      { restaurantStatus }
    );
    return response.data.data!;
  },

  async togglePauseOrders(
    ordersPaused: boolean,
    pauseReason?: string
  ): Promise<AuthoritativeMenuAvailability> {
    const response = await apiClient.patch<ApiResponse<AuthoritativeMenuAvailability>>(
      '/menu/settings/pause-orders',
      { ordersPaused, pauseReason }
    );
    return response.data.data!;
  },

  async toggleBusyMode(
    busyMode: boolean,
    busyModePrepAdjustment?: number
  ): Promise<AuthoritativeMenuAvailability> {
    const response = await apiClient.patch<ApiResponse<AuthoritativeMenuAvailability>>(
      '/menu/settings/busy-mode',
      { busyMode, busyModePrepAdjustment }
    );
    return response.data.data!;
  },

  async toggleDineIn(dineInEnabled: boolean): Promise<AuthoritativeMenuAvailability> {
    const response = await apiClient.patch<ApiResponse<AuthoritativeMenuAvailability>>(
      '/menu/settings/dine-in',
      { dineInEnabled }
    );
    return response.data.data!;
  },

  // ===== Preview & Public Menu =====
  async getMenuPreview(params?: {
    categoryId?: string;
    search?: string;
    dietaryType?: DietaryType | '';
    includeUnpublished?: boolean;
  }): Promise<MenuPreviewPayload> {
    const response = await apiClient.get<ApiResponse<MenuPreviewPayload>>('/menu/preview', {
      params,
    });
    return response.data.data!;
  },

  async getPublicRestaurantMenu(
    slug: string,
    params?: {
      categoryId?: string;
      search?: string;
      dietaryType?: DietaryType | '';
      page?: number;
      limit?: number;
    }
  ): Promise<MenuPreviewPayload> {
    const response = await apiClient.get<ApiResponse<MenuPreviewPayload>>(
      `/public/restaurants/${slug}/menu`,
      { params }
    );
    return response.data.data!;
  },
};
