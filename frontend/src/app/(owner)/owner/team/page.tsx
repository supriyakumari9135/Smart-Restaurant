'use client';

import { useQuery } from '@tanstack/react-query';
import { MailPlus, ShieldAlert, UserCheck, UserX } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { DataTable, DataTableColumn } from '@/components/common/data-table';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { InvitableStaffRole, USER_ROLES } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { InviteStaffModal } from '@/features/staff/components/invite-staff-modal';
import { useDebounce } from '@/hooks/use-debounce';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { StaffMemberItem, staffService } from '@/services/staff.service';

export default function OwnerTeamPage() {
  const { user, activeMembership, hasPermission } = useAuth();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [inviteModalOpen, setInviteModalOpen] = React.useState(false);

  const canInvite = hasPermission(PERMISSIONS.USERS_INVITE);
  const canAssignRoles = hasPermission(PERMISSIONS.USERS_ASSIGN_ROLES);
  const canUpdateStatus = hasPermission(PERMISSIONS.USERS_UPDATE);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['staff', 'list', activeMembership?.restaurantId, debouncedSearch],
    queryFn: () => staffService.listStaff({ search: debouncedSearch || undefined }),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  const handleRoleChange = async (membershipId: string, nextRole: InvitableStaffRole) => {
    setActionError(null);
    try {
      await staffService.updateStaffRole(membershipId, nextRole);
      await refetch();
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  const handleStatusToggle = async (
    membershipId: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED'
  ) => {
    setActionError(null);
    try {
      await staffService.updateStaffStatus(membershipId, nextStatus);
      await refetch();
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  const columns: DataTableColumn<StaffMemberItem>[] = [
    {
      key: 'name',
      header: 'Team Member',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#111827]">{row.name}</p>
          <p className="text-xs text-[#64748B]">{row.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => {
        const isSelfOrOwner = row.role === 'OWNER' || row.userId === user?.id;
        if (canAssignRoles && !isSelfOrOwner) {
          return (
            <select
              value={row.role}
              onChange={(e) =>
                void handleRoleChange(row.id, e.target.value as InvitableStaffRole)
              }
              aria-label={`Role for ${row.name}`}
              className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#111827]"
            >
              <option value="MANAGER">MANAGER</option>
              <option value="KITCHEN">KITCHEN</option>
              <option value="WAITER">WAITER</option>
            </select>
          );
        }
        return (
          <Badge variant={row.role === 'OWNER' ? 'purple' : 'default'}>{row.role}</Badge>
        );
      },
    },
    {
      key: 'status',
      header: 'Membership Status',
      render: (row) => (
        <StatusBadge
          status={row.status === 'ACTIVE' ? 'available' : 'cancelled'}
          label={row.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (row) => {
        if (!canUpdateStatus || row.role === 'OWNER' || row.userId === user?.id) {
          return <span className="text-xs text-[#94A3B8]">Protected</span>;
        }
        return row.status === 'ACTIVE' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleStatusToggle(row.id, 'SUSPENDED')}
            className="text-[#EF4444]"
          >
            <UserX className="h-3.5 w-3.5" />
            Suspend
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleStatusToggle(row.id, 'ACTIVE')}
            className="text-[#10B981]"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Reactivate
          </Button>
        );
      },
    },
  ];

  return (
    <ProtectedRoute
      allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER]}
      requiredPermissions={[PERMISSIONS.USERS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Team Members"
          description="View staff memberships, assign restaurant roles, and manage access."
          actions={
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={APP_ROUTES.OWNER_INVITATIONS}>View Invitations</Link>
              </Button>
              {canInvite && (
                <Button size="sm" onClick={() => setInviteModalOpen(true)}>
                  <MailPlus className="h-4 w-4" />
                  Invite Staff
                </Button>
              )}
            </>
          }
        />

        {actionError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search team by name, email, or role..."
                className="w-full sm:w-80"
              />
            </div>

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
                emptyTitle="No team members found"
                emptyDescription="Invite Managers, Kitchen, or Waiter staff to collaborate in this workspace."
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
