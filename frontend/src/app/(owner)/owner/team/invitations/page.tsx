'use client';

import { useQuery } from '@tanstack/react-query';
import { MailPlus, RefreshCw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { DataTable, DataTableColumn } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { USER_ROLES } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { InviteStaffModal } from '@/features/staff/components/invite-staff-modal';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { StaffInvitationItem, staffService } from '@/services/staff.service';

export default function OwnerInvitationsPage() {
  const { activeMembership, hasPermission } = useAuth();
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [devPreviewUrl, setDevPreviewUrl] = React.useState<string | null>(null);
  const [inviteModalOpen, setInviteModalOpen] = React.useState(false);

  const canInvite = hasPermission(PERMISSIONS.USERS_INVITE);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['staff', 'invitations', activeMembership?.restaurantId],
    queryFn: () => staffService.listInvitations(),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  const handleResend = async (invitationId: string) => {
    setFeedback(null);
    setDevPreviewUrl(null);
    try {
      const res = await staffService.resendInvitation(invitationId);
      setFeedback('Invitation token rotated and email re-issued.');
      if (res.devEmailPreview?.actionUrl) {
        setDevPreviewUrl(res.devEmailPreview.actionUrl.replace(/^https?:\/\/[^/]+/, ''));
      }
      await refetch();
    } catch (err) {
      setFeedback(extractApiErrorMessage(err));
    }
  };

  const handleRevoke = async (invitationId: string) => {
    setFeedback(null);
    setDevPreviewUrl(null);
    try {
      await staffService.revokeInvitation(invitationId);
      setFeedback('Invitation revoked.');
      await refetch();
    } catch (err) {
      setFeedback(extractApiErrorMessage(err));
    }
  };

  const columns: DataTableColumn<StaffInvitationItem>[] = [
    {
      key: 'email',
      header: 'Invitee',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#111827]">{row.staffName || row.email}</p>
          <p className="text-xs text-[#64748B]">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <Badge variant="purple">{row.role}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          status={
            row.status === 'ACCEPTED'
              ? 'available'
              : row.status === 'PENDING'
                ? 'pending'
                : 'cancelled'
          }
          label={row.status}
        />
      ),
    },
    {
      key: 'expiresAt',
      header: 'Expires',
      render: (row) => (
        <span className="text-xs text-[#64748B]">
          {new Date(row.expiresAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) =>
        row.status === 'PENDING' && canInvite ? (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleResend(row.id)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Resend
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-[#EF4444]"
              onClick={() => void handleRevoke(row.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Revoke
            </Button>
          </div>
        ) : (
          <span className="text-xs text-[#94A3B8]">—</span>
        ),
    },
  ];

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER]}
      requiredPermissions={[PERMISSIONS.USERS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Staff Invitations"
          description="Track pending staff invitations, resend expired links, or revoke unused tokens."
          actions={
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={APP_ROUTES.OWNER_TEAM}>Back to Team</Link>
              </Button>
              {canInvite && (
                <Button size="sm" onClick={() => setInviteModalOpen(true)}>
                  <MailPlus className="h-4 w-4" />
                  New Invitation
                </Button>
              )}
            </>
          }
        />

        {feedback && (
          <div className="space-y-1 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-[#111827]">
            <p className="font-medium">{feedback}</p>
            {devPreviewUrl && (
              <Link href={devPreviewUrl} className="inline-block font-semibold text-[#2563EB] underline">
                Open Dev Acceptance Link
              </Link>
            )}
          </div>
        )}

        <Card>
          <CardContent className="p-5">
            {isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : error ? (
              <ErrorState
                message={extractApiErrorMessage(error)}
                onRetry={() => void refetch()}
              />
            ) : (
              <DataTable
                columns={columns}
                data={data?.items ?? []}
                rowKey={(row) => row.id}
                emptyTitle="No invitations sent yet"
                emptyDescription="Use the New Invitation button to invite Managers, Kitchen, or Waiters."
              />
            )}
          </CardContent>
        </Card>

        <InviteStaffModal
          open={inviteModalOpen}
          onOpenChange={setInviteModalOpen}
          onInvited={() => void refetch()}
        />
      </div>
    </ProtectedRoute>
  );
}
