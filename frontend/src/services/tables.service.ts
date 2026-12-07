import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import {
  DiningTableItem,
  PublicQrResolution,
  QrPrintLayout,
  QrTableItem,
  ReservationStatusEnum,
  TableActivityItem,
  TableReservationItem,
  TableSessionRecord,
  TableStatusEnum,
} from '@/types/phase3';

export const tablesService = {
  async listTables(params?: {
    page?: number;
    limit?: number;
    search?: string;
    floor?: string;
    sectionId?: string;
    status?: TableStatusEnum;
    isActive?: boolean;
  }) {
    const res = await apiClient.get<PaginatedApiResponse<DiningTableItem>>('/tables', {
      params,
    });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async listFloors(): Promise<
    { floor: string; total: number; available: number; occupied: number }[]
  > {
    const res = await apiClient.get<
      ApiResponse<{ floor: string; total: number; available: number; occupied: number }[]>
    >('/tables/floors');
    return res.data.data ?? [];
  },

  async createTable(payload: {
    tableNumber: string;
    displayName?: string;
    capacity: number;
    sectionId?: string;
    floor: string;
    description?: string;
  }): Promise<DiningTableItem> {
    const res = await apiClient.post<ApiResponse<{ table: DiningTableItem }>>(
      '/tables',
      payload
    );
    return res.data.data!.table;
  },

  async bulkCreateTables(payload: {
    startNumber: number;
    endNumber: number;
    prefix?: string;
    zeroPad?: boolean;
    defaultCapacity: number;
    floor: string;
    sectionId?: string;
  }): Promise<{
    createdCount: number;
    skippedCount: number;
    created: DiningTableItem[];
    skipped: { tableNumber: string; reason: string }[];
  }> {
    const res = await apiClient.post<
      ApiResponse<{
        createdCount: number;
        skippedCount: number;
        created: DiningTableItem[];
        skipped: { tableNumber: string; reason: string }[];
      }>
    >('/tables/bulk', payload);
    return res.data.data!;
  },

  async getTableById(id: string): Promise<{
    table: DiningTableItem;
    activeSession: TableSessionRecord | null;
    upcomingReservations: TableReservationItem[];
    recentHistory: TableActivityItem[];
  }> {
    const res = await apiClient.get<
      ApiResponse<{
        table: DiningTableItem;
        activeSession: TableSessionRecord | null;
        upcomingReservations: TableReservationItem[];
        recentHistory: TableActivityItem[];
      }>
    >(`/tables/${id}`);
    return res.data.data!;
  },

  async getTableHistory(
    id: string,
    page = 1,
    limit = 8
  ): Promise<{
    items: TableActivityItem[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const res = await apiClient.get<
      ApiResponse<TableActivityItem[]> & {
        meta?: { page: number; limit: number; total: number; totalPages: number };
      }
    >(`/tables/${id}/history`, { params: { page, limit } });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta ?? {
        page,
        limit,
        total: res.data.data?.length ?? 0,
        totalPages: 1,
      },
    };
  },

  async updateTable(
    id: string,
    payload: Partial<{
      tableNumber: string;
      displayName: string;
      capacity: number;
      sectionId: string;
      floor: string;
      description: string;
      isActive: boolean;
    }>
  ): Promise<DiningTableItem> {
    const res = await apiClient.put<ApiResponse<{ table: DiningTableItem }>>(
      `/tables/${id}`,
      payload
    );
    return res.data.data!.table;
  },

  async updateTableStatus(id: string, status: TableStatusEnum): Promise<DiningTableItem> {
    const res = await apiClient.patch<ApiResponse<{ table: DiningTableItem }>>(
      `/tables/${id}/status`,
      { status }
    );
    return res.data.data!.table;
  },

  async deleteTable(
    id: string,
    permanent = false
  ): Promise<{ mode: 'deleted' | 'deactivated'; qrDeleted?: boolean }> {
    const res = await apiClient.delete<
      ApiResponse<{ mode: 'deleted' | 'deactivated'; qrDeleted?: boolean }>
    >(`/tables/${id}`, {
      params: permanent ? { permanent: 'true' } : undefined,
    });
    return res.data.data!;
  },

  async listActiveSessions(): Promise<TableSessionRecord[]> {
    const res = await apiClient.get<ApiResponse<TableSessionRecord[]>>(
      '/tables/sessions/active'
    );
    return res.data.data ?? [];
  },

  async openSession(
    tableId: string,
    payload: { guestCount: number; guestName?: string; notes?: string }
  ): Promise<TableSessionRecord> {
    const res = await apiClient.post<ApiResponse<{ session: TableSessionRecord }>>(
      `/tables/${tableId}/sessions/open`,
      payload
    );
    return res.data.data!.session;
  },

  async closeSession(
    tableId: string,
    sessionId: string,
    notes?: string
  ): Promise<{ session: TableSessionRecord; tableStatus: TableStatusEnum }> {
    const res = await apiClient.post<
      ApiResponse<{ session: TableSessionRecord; tableStatus: TableStatusEnum }>
    >(`/tables/${tableId}/sessions/${sessionId}/close`, { notes });
    return res.data.data!;
  },

  async listReservations(params?: {
    page?: number;
    limit?: number;
    status?: ReservationStatusEnum;
    tableId?: string;
  }) {
    const res = await apiClient.get<PaginatedApiResponse<TableReservationItem>>(
      '/tables/reservations',
      { params }
    );
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async createReservation(
    tableId: string,
    payload: {
      customerName: string;
      customerPhone: string;
      customerEmail?: string;
      partySize: number;
      reservedFor: string;
      durationMinutes?: number;
      notes?: string;
    }
  ): Promise<TableReservationItem> {
    const res = await apiClient.post<ApiResponse<{ reservation: TableReservationItem }>>(
      `/tables/${tableId}/reservations`,
      payload
    );
    return res.data.data!.reservation;
  },

  async updateReservationStatus(
    reservationId: string,
    status: ReservationStatusEnum
  ): Promise<void> {
    await apiClient.patch(`/tables/reservations/${reservationId}/status`, { status });
  },

  async listQrTables(params?: { search?: string; floor?: string; sectionId?: string }): Promise<{
    items: QrTableItem[];
    branding: {
      restaurantName: string;
      logo?: string;
      primaryColor: string;
      secondaryColor: string;
      qrSettings: {
        showRestaurantName: boolean;
        showTableNumber: boolean;
        printLayout: QrPrintLayout;
      };
    };
  }> {
    const res = await apiClient.get<
      ApiResponse<{
        items: QrTableItem[];
        branding: {
          restaurantName: string;
          logo?: string;
          primaryColor: string;
          secondaryColor: string;
          qrSettings: {
            showRestaurantName: boolean;
            showTableNumber: boolean;
            printLayout: QrPrintLayout;
          };
        };
      }>
    >('/tables/qr/list', { params });
    return res.data.data!;
  },

  async downloadTableQrBlob(tableId: string, format: 'png' | 'svg'): Promise<Blob> {
    const res = await apiClient.get(`/tables/${tableId}/qr/download`, {
      params: { format },
      responseType: 'blob',
    });
    return res.data as Blob;
  },

  async regenerateQr(tableId: string): Promise<{
    id: string;
    tableNumber: string;
    qrVersion: number;
    qrUrl: string;
    qrPngDataUrl: string;
  }> {
    const res = await apiClient.post<
      ApiResponse<{
        id: string;
        tableNumber: string;
        qrVersion: number;
        qrUrl: string;
        qrPngDataUrl: string;
      }>
    >(`/tables/${tableId}/qr/regenerate`);
    return res.data.data!;
  },

  async resolvePublicQr(token: string): Promise<PublicQrResolution> {
    const res = await apiClient.get<ApiResponse<PublicQrResolution>>(
      `/public/qr/${encodeURIComponent(token)}`
    );
    return res.data.data!;
  },
};
