'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { Layers, MailPlus, ShieldAlert, ShieldCheck, UserCheck, UserX } from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { InvitableStaffRole, USER_ROLES } from '@/constants/roles';
import { APP_ROUTES } from '@/constants/routes';
import { InviteStaffModal } from '@/features/staff/components/invite-staff-modal';
import { useDebounce } from '@/hooks/use-debounce';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { diningSectionsService } from '@/services/dining-sections.service';
import { operationsService } from '@/services/operations.service';
import { StaffMemberItem, staffService } from '@/services/staff.service';
import { tablesService } from '@/services/tables.service';

export default function OwnerTeamPage() {
  const { user, activeMembership, hasPermission } = useAuth();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [inviteModalOpen, setInviteModalOpen] = React.useState(false);
  const [assignTarget, setAssignTarget] = React.useState<StaffMemberItem | null>(null);
  const [selectedSections, setSelectedSections] = React.useState<string[]>([]);
  const [selectedTables, setSelectedTables] = React.useState<string[]>([]);
  const [permTarget, setPermTarget] = React.useState<StaffMemberItem | null>(null);
  const [selectedPermissions, setSelectedPermissions] = React.useState<string[]>([]);

  const savePermissionsMutation = useMutation({
    mutationFn: () => staffService.updateStaffPermissions(permTarget!.id, selectedPermissions),
    onSuccess: async () => {
      setPermTarget(null);
      setActionError(null);
      await refetch();
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const nonAdminPermissions = React.useMemo(
    () => Object.values(PERMISSIONS).filter((p) => !p.startsWith('admin:')),
    []
  );

  const sectionsQuery = useQuery({
    queryKey: ['dining-sections', activeMembership?.restaurantId],
    queryFn: () => diningSectionsService.listSections(),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  const tablesQuery = useQuery({
    queryKey: ['tables', activeMembership?.restaurantId],
    queryFn: () => tablesService.listTables({ limit: 100 }),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  const saveAssignmentsMutation = useMutation({
    mutationFn: () =>
      operationsService.updateStaffAssignments(assignTarget!.id, {
        assignedSectionIds: selectedSections,
        assignedTableIds: selectedTables,
      }),
    onSuccess: async () => {
      setAssignTarget(null);
      setActionError(null);
      await refetch();
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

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
      key: 'assignments',
      header: 'Floor Scope',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#64748B]">
          <span>
            {(row.assignedSectionIds?.length ?? 0)} sections · {(row.assignedTableIds?.length ?? 0)} tables
          </span>
          {canUpdateStatus && row.role !== 'OWNER' && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAssignTarget(row);
                  setSelectedSections(row.assignedSectionIds ?? []);
                  setSelectedTables(row.assignedTableIds ?? []);
                }}
              >
                <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
                Assign
              </Button>
              {canAssignRoles && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPermTarget(row);
                    setSelectedPermissions(row.permissions ?? []);
                  }}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#8B5CF6]" />
                  Perms
                </Button>
              )}
            </>
          )}
        </div>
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

        <Dialog open={Boolean(assignTarget)} onOpenChange={(o) => !o && setAssignTarget(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Floor Assignments — {assignTarget?.name}</DialogTitle>
              <DialogDescription>
                Assign dining sections or specific tables covered by this team member.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-[#111827]">Dining Sections</p>
                <div className="grid grid-cols-2 gap-2">
                  {(sectionsQuery.data ?? []).map((sec) => {
                    const checked = selectedSections.includes(sec.id);
                    return (
                      <label
                        key={sec.id}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E7EB] p-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedSections((prev) =>
                              e.target.checked
                                ? [...prev, sec.id]
                                : prev.filter((id) => id !== sec.id)
                            )
                          }
                        />
                        <span>{sec.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold text-[#111827]">Specific Tables</p>
                <div className="grid grid-cols-3 gap-2">
                  {(tablesQuery.data?.items ?? []).map((tbl) => {
                    const checked = selectedTables.includes(tbl.id);
                    return (
                      <label
                        key={tbl.id}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E7EB] p-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedTables((prev) =>
                              e.target.checked
                                ? [...prev, tbl.id]
                                : prev.filter((id) => id !== tbl.id)
                            )
                          }
                        />
                        <span>Table {tbl.tableNumber}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAssignTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={saveAssignmentsMutation.isPending}
                  onClick={() => saveAssignmentsMutation.mutate()}
                >
                  Save Assignments
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(permTarget)} onOpenChange={(o) => !o && setPermTarget(null)}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Configure Permissions — {permTarget?.name}</DialogTitle>
              <DialogDescription>
                Customize granular permissions for this {permTarget?.role} membership.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {nonAdminPermissions.map((perm) => {
                  const checked = selectedPermissions.includes(perm);
                  return (
                    <label
                      key={perm}
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E5E7EB] p-2 font-mono text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedPermissions((prev) =>
                            e.target.checked
                              ? [...prev, perm]
                              : prev.filter((item) => item !== perm)
                          )
                        }
                      />
                      <span className="truncate">{perm}</span>
                    </label>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPermTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={savePermissionsMutation.isPending}
                  onClick={() => savePermissionsMutation.mutate()}
                >
                  Save Permissions
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
