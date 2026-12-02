'use client';

import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, ShieldOff } from 'lucide-react';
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
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState('');
  const debouncedSearch = useDebounce(search, 300);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'users', debouncedSearch],
    queryFn: () => adminService.listUsers({ search: debouncedSearch || undefined }),
    enabled: Boolean(user?.isSuperAdmin),
  });

  const handleStatusChange = async (userId: string, accountStatus: 'ACTIVE' | 'SUSPENDED') => {
    setActionError(null);
    try {
      await adminService.updateUserStatus(userId, accountStatus);
      await refetch();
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
        </div>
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
      header: 'Verified',
      render: (row) => (
        <Badge variant={row.emailVerified ? 'green' : 'yellow'}>
          {row.emailVerified ? 'Verified' : 'Pending'}
        </Badge>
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
          title="Platform Users"
          description="Inspect user verification states and suspend or reactivate compromised accounts."
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-5">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search users by name or email..."
              className="w-full sm:w-80"
            />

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
