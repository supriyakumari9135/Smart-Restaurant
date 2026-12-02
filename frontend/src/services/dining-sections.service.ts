import { apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import { DiningSectionItem } from '@/types/phase3';

export const diningSectionsService = {
  async listSections(): Promise<DiningSectionItem[]> {
    const res = await apiClient.get<ApiResponse<DiningSectionItem[]>>('/dining-sections');
    return res.data.data ?? [];
  },

  async createSection(payload: {
    name: string;
    description?: string;
    floor: string;
    color: string;
    displayOrder?: number;
  }): Promise<DiningSectionItem> {
    const res = await apiClient.post<ApiResponse<DiningSectionItem>>(
      '/dining-sections',
      payload
    );
    return res.data.data!;
  },

  async updateSection(
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      floor: string;
      color: string;
      displayOrder: number;
      isActive: boolean;
    }>
  ): Promise<DiningSectionItem> {
    const res = await apiClient.put<ApiResponse<DiningSectionItem>>(
      `/dining-sections/${id}`,
      payload
    );
    return res.data.data!;
  },

  async updateSectionStatus(id: string, isActive: boolean): Promise<void> {
    await apiClient.patch(`/dining-sections/${id}/status`, { isActive });
  },

  async deleteSection(id: string, reassignToSectionId?: string): Promise<void> {
    await apiClient.delete(`/dining-sections/${id}`, {
      params: reassignToSectionId ? { reassignToSectionId } : undefined,
    });
  },
};
