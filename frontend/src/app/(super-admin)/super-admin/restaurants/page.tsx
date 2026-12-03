'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { CreditCard, ShieldCheck, ShieldOff } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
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
import { useDebounce } from '@/hooks/use-debounce';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { AdminRestaurantItem, adminService } from '@/services/admin.service';

function SuperAdminRestaurantsContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState(() => searchParams.get('search') ?? '');
  const debouncedSearch = useDebounce(search, 300);
  const [planTarget, setPlanTarget] = React.useState<AdminRestaurantItem | null>(null);
  const [selectedPlanCode, setSelectedPlanCode] = React.useState<
    'TRIAL' | 'MONTHLY' | 'SIX_MONTHS'
  >('MONTHLY');
  const [selectedSubStatus, setSelectedSubStatus] = React.useState<
    'TRIALING' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'CANCELLED' | 'PAST_DUE'
  >('ACTIVE');

  const assignMutation = useMutation({
    mutationFn: () =>
      adminService.assignSubscription({
        restaurantId: planTarget!.id,
        planCode: selectedPlanCode,
        status: selectedSubStatus,
      }),
    onSuccess: async () => {
      setPlanTarget(null);
      setActionError(null);
      await refetch();
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'restaurants', debouncedSearch],
    queryFn: () => adminService.listRestaurants({ search: debouncedSearch || undefined }),
    enabled: Boolean(user?.isSuperAdmin),
  });

  const handleStatusChange = async (
    restaurantId: string,
    status: 'ACTIVE' | 'SUSPENDED'
  ) => {
    setActionError(null);
    try {
      await adminService.updateRestaurantStatus(restaurantId, status);
      await refetch();
    } catch (err) {
      setActionError(extractApiErrorMessage(err));
    }
  };

  const columns: DataTableColumn<AdminRestaurantItem>[] = [
    {
      key: 'name',
      header: 'Restaurant',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#111827]">{row.name}</p>
          <p className="text-xs text-[#64748B]">
            /{row.slug} • {row.restaurantType}
          </p>
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (row) => (
        <div>
          <p className="font-medium text-[#111827]">{row.owner?.name ?? '—'}</p>
          <p className="text-xs text-[#64748B]">{row.owner?.email ?? row.email}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (row) => <Badge variant="purple">{row.subscription.plan}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          status={row.status === 'ACTIVE' ? 'available' : 'cancelled'}
          label={row.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Control',
      align: 'right',
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setPlanTarget(row);
              setSelectedPlanCode(
                row.subscription.plan === 'SIX_MONTHS'
                  ? 'SIX_MONTHS'
                  : row.subscription.plan === 'TRIAL'
                    ? 'TRIAL'
                    : 'MONTHLY'
              );
            }}
          >
            <CreditCard className="h-3.5 w-3.5 text-[#8B5CF6]" />
            Plan
          </Button>
          {row.status === 'ACTIVE' ? (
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
              Reactivate
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_RESTAURANTS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Registered Restaurants"
          description="Inspect tenant workspaces, subscription tiers, and suspend or reactivate restaurant access."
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
              placeholder="Search restaurants by name, slug, or email..."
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
                emptyTitle="No restaurants registered yet"
                emptyDescription="Restaurants appear here once owners complete onboarding."
              />
            )}
          </CardContent>
        </Card>
        <Dialog open={Boolean(planTarget)} onOpenChange={(o) => !o && setPlanTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assign Plan — {planTarget?.name}</DialogTitle>
              <DialogDescription>
                Update SaaS tier and entitlement window for this tenant.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Subscription Plan</label>
                <select
                  value={selectedPlanCode}
                  onChange={(e) =>
                    setSelectedPlanCode(e.target.value as 'TRIAL' | 'MONTHLY' | 'SIX_MONTHS')
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="TRIAL">Free Trial</option>
                  <option value="MONTHLY">Monthly Plan (₹299)</option>
                  <option value="SIX_MONTHS">6-Month Plan (₹1,194)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold">Status</label>
                <select
                  value={selectedSubStatus}
                  onChange={(e) =>
                    setSelectedSubStatus(
                      e.target.value as
                        | 'TRIALING'
                        | 'ACTIVE'
                        | 'EXPIRING'
                        | 'EXPIRED'
                        | 'CANCELLED'
                        | 'PAST_DUE'
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIALING">TRIALING</option>
                  <option value="EXPIRING">EXPIRING</option>
                  <option value="EXPIRED">EXPIRED</option>
                  <option value="PAST_DUE">PAST_DUE</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setPlanTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={assignMutation.isPending}
                  onClick={() => assignMutation.mutate()}
                >
                  Assign Plan
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}

export default function SuperAdminRestaurantsPage() {
  return (
    <React.Suspense fallback={<LoadingState label="Loading restaurants..." />}>
      <SuperAdminRestaurantsContent />
    </React.Suspense>
  );
}
