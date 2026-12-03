'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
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
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminSubscriptionsPage() {
  const queryClient = useQueryClient();
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [restaurantId, setRestaurantId] = React.useState('');
  const [planCode, setPlanCode] = React.useState<'TRIAL' | 'STARTER' | 'GROWTH' | 'ENTERPRISE'>(
    'STARTER'
  );
  const [billingCycle, setBillingCycle] = React.useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [status, setStatus] = React.useState<
    'TRIALING' | 'ACTIVE' | 'GRACE_PERIOD' | 'CANCELLED' | 'EXPIRED'
  >('ACTIVE');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const subsQuery = useQuery({
    queryKey: ['admin', 'subscriptions'],
    queryFn: () => adminService.listSubscriptions(),
  });

  const restQuery = useQuery({
    queryKey: ['admin', 'restaurants', 'all-for-subs'],
    queryFn: () => adminService.listRestaurants({ limit: 100 }),
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      adminService.assignSubscription({
        restaurantId,
        planCode,
        billingCycle,
        status,
      }),
    onSuccess: async () => {
      setAssignOpen(false);
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'restaurants'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      ]);
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_RESTAURANTS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Tenant Subscriptions & Entitlements"
          description="Manage billing cycles, trial expirations, grace periods, and plan assignments."
          actions={
            <Button variant="orange" size="sm" onClick={() => setAssignOpen(true)}>
              <Plus className="h-4 w-4" />
              Assign / Update Subscription
            </Button>
          }
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-3 p-5">
            {subsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : subsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(subsQuery.error)}
                onRetry={() => void subsQuery.refetch()}
              />
            ) : (subsQuery.data ?? []).length === 0 ? (
              <div className="py-12 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  No subscriptions assigned yet.
                </p>
              </div>
            ) : (
              subsQuery.data!.map((sub) => {
                const restObj = typeof sub.restaurantId === 'object' ? sub.restaurantId : null;
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">
                          {restObj?.name ?? String(sub.restaurantId)}
                        </span>
                        <Badge variant="purple">{sub.planCode}</Badge>
                        <Badge
                          variant={
                            sub.status === 'ACTIVE'
                              ? 'green'
                              : sub.status === 'TRIALING'
                                ? 'default'
                                : sub.status === 'GRACE_PERIOD'
                                  ? 'yellow'
                                  : 'red'
                          }
                        >
                          {sub.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Cycle: {sub.billingCycle} · Started{' '}
                        {new Date(sub.startDate).toLocaleDateString()}
                        {sub.endDate ? ` · Ends ${new Date(sub.endDate).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assign / Update Subscription</DialogTitle>
              <DialogDescription>
                Select a restaurant tenant and configure plan tier, cycle, and lifecycle status.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Restaurant</label>
                <select
                  value={restaurantId}
                  onChange={(e) => setRestaurantId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select restaurant...</option>
                  {(restQuery.data?.items ?? []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} (/{r.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold">Plan</label>
                  <select
                    value={planCode}
                    onChange={(e) =>
                      setPlanCode(e.target.value as 'TRIAL' | 'STARTER' | 'GROWTH' | 'ENTERPRISE')
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                  >
                    <option value="TRIAL">TRIAL</option>
                    <option value="STARTER">STARTER</option>
                    <option value="GROWTH">GROWTH</option>
                    <option value="ENTERPRISE">ENTERPRISE</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold">Cycle</label>
                  <select
                    value={billingCycle}
                    onChange={(e) => setBillingCycle(e.target.value as 'MONTHLY' | 'YEARLY')}
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="YEARLY">YEARLY</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold">Status</label>
                <select
                  value={status}
                  onChange={(e) =>
                    setStatus(
                      e.target.value as
                        | 'TRIALING'
                        | 'ACTIVE'
                        | 'GRACE_PERIOD'
                        | 'CANCELLED'
                        | 'EXPIRED'
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIALING">TRIALING</option>
                  <option value="GRACE_PERIOD">GRACE_PERIOD</option>
                  <option value="EXPIRED">EXPIRED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setAssignOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!restaurantId || assignMutation.isPending}
                  onClick={() => assignMutation.mutate()}
                >
                  Save Subscription
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
