import { API_BASE_URL, apiClient } from '@/lib/api-client';
import { ApiResponse } from '@/types/api';
import { AnalyticsOverviewData, AnalyticsRange } from '@/types/operations';

export const analyticsService = {
  async getOverview(params?: {
    range?: AnalyticsRange;
    startDate?: string;
    endDate?: string;
  }): Promise<AnalyticsOverviewData> {
    const res = await apiClient.get<ApiResponse<AnalyticsOverviewData>>('/analytics/overview', {
      params,
    });
    return res.data.data!;
  },

  async downloadCsvReport(params?: {
    range?: AnalyticsRange;
    startDate?: string;
    endDate?: string;
  }): Promise<Blob> {
    const res = await apiClient.get<Blob>('/analytics/export', {
      params,
      responseType: 'blob',
    });
    return res.data;
  },

  getExportUrl(range: AnalyticsRange = '30d'): string {
    return `${API_BASE_URL}/analytics/export?range=${range}`;
  },
};
