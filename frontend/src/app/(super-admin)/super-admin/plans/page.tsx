'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Pencil } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { SubscriptionPlanRecord } from '@/types/operations';

export default function SuperAdminPlansPage() {
  const queryClient = useQueryClient();
  const [editPlan, setEditPlan] = React.useState<SubscriptionPlanRecord | null>(null);
  const [monthlyPrice, setMonthlyPrice] = React.useState('0');
  const [yearlyPrice, setYearlyPrice] = React.useState('0');
  const [maxTables, setMaxTables] = React.useState('25');
  const [maxStaff, setMaxStaff] = React.useState('10');
  const [maxItems, setMaxItems] = React.useState('150');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: ['admin', 'plans'],
    queryFn: () => adminService.listPlans(),
  });

  const subscriptionsQuery = useQuery({
    queryKey: ['admin', 'subscriptions'],
    queryFn: () => adminService.listSubscriptions(),
  });

  const updatePlanMutation = useMutation({
    mutationFn: () =>
      adminService.updatePlan(editPlan!.id, {
        monthlyPrice: Number(monthlyPrice),
        yearlyPrice: Number(yearlyPrice),
        limits: {
          ...editPlan!.limits,
          maxTables: Number(maxTables),
          maxStaffAccounts: Number(maxStaff),
          maxMenuItems: Number(maxItems),
        },
      }),
    onSuccess: async () => {
      setEditPlan(null);
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'plans'] });
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const openEditor = (plan: SubscriptionPlanRecord) => {
    setEditPlan(plan);
    setMonthlyPrice(String(plan.monthlyPrice));
    setYearlyPrice(String(plan.yearlyPrice));
    setMaxTables(String(plan.limits.maxTables));
    setMaxStaff(String(plan.limits.maxStaffAccounts));
    setMaxItems(String(plan.limits.maxMenuItems));
  };

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_SETTINGS_MANAGE]}
    >
      <div className="space-y-6">
        <PageHeader
          title="SaaS Subscription Plans & Entitlements"
          description="Configure resource quotas across plans and monitor active tenant billing cycles."
          badge={<Badge variant="purple">SaaS Monetization</Badge>}
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        {plansQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={3} />
        ) : plansQuery.error ? (
          <ErrorState
            message={extractApiErrorMessage(plansQuery.error)}
            onRetry={() => void plansQuery.refetch()}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(plansQuery.data ?? []).map((plan) => (
              <Card key={plan.id} className="flex flex-col justify-between border-[#E5E7EB] bg-white">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <Badge variant={plan.code === 'ENTERPRISE' ? 'purple' : 'default'}>
                      {plan.code}
                    </Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditor(plan)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <CardTitle className="mt-2">{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <p className="text-xl font-extrabold text-[#111827]">
                    {plan.currency} {plan.monthlyPrice}
                    <span className="text-xs font-normal text-[#64748B]">/mo</span>
                  </p>
                  <div className="space-y-1 border-t border-[#E5E7EB] pt-2 text-[#64748B]">
                    <p>Max Tables: {plan.limits.maxTables}</p>
                    <p>Max Staff: {plan.limits.maxStaffAccounts}</p>
                    <p>Max Menu Items: {plan.limits.maxMenuItems}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-[#10B981]" />
              Active Restaurant Subscriptions
            </CardTitle>
            <CardDescription>
              Historical data remains readable even when a subscription enters grace period or expires.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {subscriptionsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={3} />
            ) : (subscriptionsQuery.data ?? []).length === 0 ? (
              <p className="text-xs text-[#64748B]">
                No custom restaurant subscriptions assigned yet.
              </p>
            ) : (
              subscriptionsQuery.data!.map((sub) => {
                const restObj =
                  typeof sub.restaurantId === 'object' ? sub.restaurantId : null;
                return (
                  <div
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-bold text-[#111827]">
                        {restObj?.name ?? String(sub.restaurantId)}
                      </span>
                      <span className="ml-2 text-[#64748B]">
                        Plan: <strong>{sub.planCode}</strong> ({sub.billingCycle})
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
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
                      {sub.endDate && (
                        <span className="text-[#64748B]">
                          Ends {new Date(sub.endDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Dialog open={Boolean(editPlan)} onOpenChange={(o) => !o && setEditPlan(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Plan — {editPlan?.name}</DialogTitle>
              <DialogDescription>Adjust pricing and SaaS resource limits.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Monthly Price</label>
                <input
                  type="number"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Yearly Price</label>
                <input
                  type="number"
                  value={yearlyPrice}
                  onChange={(e) => setYearlyPrice(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Max Tables</label>
                <input
                  type="number"
                  value={maxTables}
                  onChange={(e) => setMaxTables(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Max Staff</label>
                <input
                  type="number"
                  value={maxStaff}
                  onChange={(e) => setMaxStaff(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Max Menu Items</label>
                <input
                  type="number"
                  value={maxItems}
                  onChange={(e) => setMaxItems(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setEditPlan(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={updatePlanMutation.isPending}
                onClick={() => updatePlanMutation.mutate()}
              >
                Save Plan Limits
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
