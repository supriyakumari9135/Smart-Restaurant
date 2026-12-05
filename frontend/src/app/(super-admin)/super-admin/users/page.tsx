'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ShieldCheck, ShieldOff, XCircle } from 'lucide-react';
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
import { useDebounce } from '@/hooks/use-debounce';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { adminService } from '@/services/admin.service';
import { AuthUser } from '@/types/auth';

export default function SuperAdminUsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<
    '' | 'PENDING_VERIFICATION' | 'ACTIVE' | 'REJECTED' | 'SUSPENDED'
  >('');
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'users', debouncedSearch, statusFilter],
    queryFn: () =>
      adminService.listUsers({
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
      }),
    enabled: Boolean(user?.isSuperAdmin),
  });

  const handleStatusChange = async (userId: string, accountStatus: 'ACTIVE' | 'SUSPENDED') => {
    setActionError(null);
    try {
      await adminService.updateUserStatus(userId, accountStatus);
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  const handleReviewDecision = async (userId: string, decision: 'APPROVE' | 'REJECT') => {
    setActionError(null);
    let note: string | undefined;
    if (decision === 'REJECT' && typeof window !== 'undefined') {
      const input = window.prompt('Optional rejection reason shown to the applicant:', '');
      if (input === null) return;
      note = input.trim() || undefined;
    }
    try {
      await adminService.reviewUserRegistration(userId, { decision, note });
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  const columns: DataTableColumn<AuthUser>[] = [
    {
      key: 'name',
      header: 'User',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#111827]">{row.name}</p>
          <p className="text-xs text-[#64748B]">{row.email}</p>
          {row.restaurantNameHint && (
            <p className="mt-0.5 text-[11px] font-medium text-[#2563EB]">
              Restaurant: {row.restaurantNameHint}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'tracking',
      header: 'Tracking ID',
      render: (row) =>
        row.registrationTrackingId ? (
          <code className="rounded bg-[#F8FAFC] px-2 py-0.5 font-mono text-xs font-bold text-[#111827]">
            {row.registrationTrackingId}
          </code>
        ) : (
          <span className="text-xs text-[#94A3B8]">—</span>
        ),
    },
    {
      key: 'role',
      header: 'Platform Type',
      render: (row) =>
        row.isSuperAdmin ? (
          <Badge variant="purple">SUPER_ADMIN</Badge>
        ) : (
          <Badge variant="neutral">Tenant User</Badge>
        ),
    },
    {
      key: 'verified',
      header: 'Admin Verification',
      render: (row) =>
        row.accountStatus === 'REJECTED' || row.adminReviewStatus === 'REJECTED' ? (
          <Badge variant="red">Rejected</Badge>
        ) : row.accountStatus === 'ACTIVE' || row.adminReviewStatus === 'APPROVED' ? (
          <Badge variant="green">Approved</Badge>
        ) : (
          <Badge variant="yellow">Under Review</Badge>
        ),
    },
    {
      key: 'status',
      header: 'Account Status',
      render: (row) => (
        <StatusBadge
          status={row.accountStatus === 'ACTIVE' ? 'available' : 'cancelled'}
          label={row.accountStatus}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Control',
      align: 'right',
      render: (row) =>
        row.isSuperAdmin ? (
          <span className="text-xs text-[#94A3B8]">Protected</span>
        ) : row.accountStatus === 'PENDING_VERIFICATION' ? (
          <div className="flex justify-end gap-1.5">
            <Button
              type="button"
              variant="emerald"
              size="sm"
              onClick={() => void handleReviewDecision(row.id, 'APPROVE')}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-[#EF4444]"
              onClick={() => void handleReviewDecision(row.id, 'REJECT')}
            >
              <XCircle className="h-3.5 w-3.5" />
              Reject
            </Button>
          </div>
        ) : row.accountStatus === 'ACTIVE' ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-[#EF4444]"
            onClick={() => void handleStatusChange(row.id, 'SUSPENDED')}
          >
            <ShieldOff className="h-3.5 w-3.5" />
            Suspend
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-[#10B981]"
            onClick={() => void handleStatusChange(row.id, 'ACTIVE')}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Activate
          </Button>
        ),
    },
  ];

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_USERS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Platform Users & Verifications"
          description="Manually verify new restaurant registration requests, track IDs, and manage account access."
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search by Tracking ID, name, or email..."
                className="w-full sm:w-80"
              />
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['', 'All'],
                    ['PENDING_VERIFICATION', 'Under Review'],
                    ['ACTIVE', 'Active'],
                    ['REJECTED', 'Rejected'],
                    ['SUSPENDED', 'Suspended'],
                  ] as const
                ).map(([value, label]) => (
                  <Button
                    key={value || 'ALL'}
                    type="button"
                    size="sm"
                    variant={statusFilter === value ? 'default' : 'outline'}
                    onClick={() => setStatusFilter(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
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
                emptyTitle="No users found"
                emptyDescription="Registered owners and staff will appear here."
              />
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
