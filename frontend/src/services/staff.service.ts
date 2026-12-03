import { InvitableStaffRole } from '@/constants/roles';
import { apiClient } from '@/lib/api-client';
import { ApiResponse, PaginatedApiResponse } from '@/types/api';
import { AuthSessionPayload, DevEmailPreview } from '@/types/auth';

export interface StaffMemberItem {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone?: string;
  accountStatus: string;
  role: string;
  permissions: string[];
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
  assignedSectionIds?: string[];
  assignedTableIds?: string[];
  joinedAt?: string;
  createdAt: string;
}

export interface StaffInvitationItem {
  id: string;
  email: string;
  staffName?: string;
  role: InvitableStaffRole;
  status: 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
  message?: string;
  expiresAt: string;
  acceptedAt?: string;
  invitedBy?: { id: string; name: string; email: string } | null;
  createdAt: string;
}

export interface InspectedInvitation {
  email: string;
  staffName?: string;
  role: InvitableStaffRole;
  restaurantName: string;
  restaurantStatus: string;
  existingAccount: boolean;
  expiresAt: string;
}

export const staffService = {
  async listStaff(params?: { page?: number; limit?: number; search?: string }) {
    const res = await apiClient.get<PaginatedApiResponse<StaffMemberItem>>('/staff', {
      params,
    });
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async listInvitations(params?: { page?: number; limit?: number; status?: string }) {
    const res = await apiClient.get<PaginatedApiResponse<StaffInvitationItem>>(
      '/staff/invitations',
      { params }
    );
    return {
      items: res.data.data ?? [],
      meta: res.data.meta,
    };
  },

  async createInvitation(payload: {
    email: string;
    staffName?: string;
    role: InvitableStaffRole;
    message?: string;
  }) {
    const res = await apiClient.post<
      ApiResponse<{
        invitation: StaffInvitationItem;
        emailDeliveryMode: string;
        devEmailPreview?: DevEmailPreview;
      }>
    >('/staff/invitations', payload);
    return res.data.data!;
  },

  async resendInvitation(invitationId: string) {
    const res = await apiClient.post<
      ApiResponse<{
        invitationId: string;
        expiresAt: string;
        devEmailPreview?: DevEmailPreview;
      }>
    >('/staff/invitations/resend', { invitationId });
    return res.data.data!;
  },

  async revokeInvitation(invitationId: string): Promise<void> {
    await apiClient.delete(`/staff/invitations/${invitationId}`);
  },

  async inspectInvitation(token: string): Promise<InspectedInvitation> {
    const res = await apiClient.get<ApiResponse<InspectedInvitation>>(
      '/staff/invitations/inspect',
      { params: { token } }
    );
    return res.data.data!;
  },

  async acceptInvitation(payload: {
    token: string;
    name?: string;
    phone?: string;
    password?: string;
    confirmPassword?: string;
  }): Promise<AuthSessionPayload> {
    const res = await apiClient.post<ApiResponse<AuthSessionPayload>>(
      '/staff/invitations/accept',
      payload
    );
    return res.data.data!;
  },

  async updateStaffRole(membershipId: string, role: InvitableStaffRole): Promise<void> {
    await apiClient.patch(`/staff/${membershipId}/role`, { role });
  },

  async updateStaffPermissions(membershipId: string, permissions: string[]): Promise<void> {
    await apiClient.patch(`/staff/${membershipId}/permissions`, { permissions });
  },

  async updateStaffStatus(
    membershipId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED'
  ): Promise<void> {
    await apiClient.patch(`/staff/${membershipId}/status`, { status });
  },
};
