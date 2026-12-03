'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Search, XCircle } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { formatINR } from '@/lib/utils';
import { adminService } from '@/services/admin.service';

const STATUS_FILTERS = [
  'ALL',
  'TRIALING',
  'ACTIVE',
  'EXPIRING',
  'EXPIRED',
  'CANCELLED',
  'PAST_DUE',
] as const;

export default function SuperAdminSubscriptionsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<string>('ALL');
  const [searchTerm, setSearchTerm] = React.useState('');
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [restaurantId, setRestaurantId] = React.useState('');
  const [planCode, setPlanCode] = React.useState<'MONTHLY' | 'SIX_MONTHS' | 'TRIAL'>('MONTHLY');
  const [status, setStatus] = React.useState<
    'TRIALING' | 'ACTIVE' | 'EXPIRING' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE'
  >('ACTIVE');
  const [notes, setNotes] = React.useState('');
  const [extendTarget, setExtendTarget] = React.useState<{
    restaurantId: string;
    name: string;
    mode: 'TRIAL' | 'PAID';
  } | null>(null);
  const [extraDays, setExtraDays] = React.useState('7');
  const [extendReason, setExtendReason] = React.useState('');
  const [cancelTarget, setCancelTarget] = React.useState<{
    restaurantId: string;
    name: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const subsQuery = useQuery({
    queryKey: ['admin', 'subscriptions', statusFilter, searchTerm],
    queryFn: () =>
      adminService.listSubscriptions({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: searchTerm.trim() || undefined,
      }),
  });

  const restQuery = useQuery({
    queryKey: ['admin', 'restaurants', 'all-for-subs'],
    queryFn: () => adminService.listRestaurants({ limit: 100 }),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'plans-dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'restaurants'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
    ]);
  };

  const assignMutation = useMutation({
    mutationFn: () =>
      adminService.assignSubscription({
        restaurantId,
        planCode,
        status,
        notes: notes.trim() || undefined,
      }),
    onSuccess: async () => {
      setAssignOpen(false);
      setNotes('');
      setActionError(null);
      await refreshAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const extendMutation = useMutation({
    mutationFn: () =>
      extendTarget!.mode === 'TRIAL'
        ? adminService.extendTrial(extendTarget!.restaurantId, {
            extraDays: Number(extraDays),
            reason: extendReason.trim(),
          })
        : adminService.extendPaidSubscription(extendTarget!.restaurantId, {
            extraDays: Number(extraDays),
            reason: extendReason.trim(),
          }),
    onSuccess: async () => {
      setExtendTarget(null);
      setExtendReason('');
      setActionError(null);
      await refreshAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      adminService.cancelSubscription(cancelTarget!.restaurantId, {
        reason: cancelReason.trim(),
      }),
    onSuccess: async () => {
      setCancelTarget(null);
      setCancelReason('');
      setActionError(null);
      await refreshAll();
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
          title="Restaurant Subscriptions (INR)"
          description="Monitor trial expirations, Monthly (₹299) and 6-Month (₹1,194) plans, and audited manual extensions."
          actions={
            <Button variant="orange" size="sm" onClick={() => setAssignOpen(true)}>
              <Plus className="h-4 w-4" />
              Assign Subscription
            </Button>
          }
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {STATUS_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      statusFilter === st
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search restaurant name..."
                  className="w-full rounded-xl border border-[#E5E7EB] bg-slate-50 py-2 pr-3 pl-9 text-xs"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 p-5 pt-0">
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
                  No subscriptions match your filters.
                </p>
              </div>
            ) : (
              subsQuery.data!.map((sub) => {
                const restObj = typeof sub.restaurantId === 'object' ? sub.restaurantId : null;
                const restId = restObj?._id ?? String(sub.restaurantId);
                const restName = restObj?.name ?? restId;
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">{restName}</span>
                        <Badge variant="purple">{sub.planName ?? sub.planCode}</Badge>
                        <Badge
                          variant={
                            sub.status === 'ACTIVE'
                              ? 'green'
                              : sub.status === 'TRIALING'
                                ? 'default'
                                : sub.status === 'EXPIRING'
                                  ? 'yellow'
                                  : 'red'
                          }
                        >
                          {sub.status}
                        </Badge>
                        <span className="text-xs font-bold text-emerald-700">
                          {sub.amount && sub.amount > 0 ? formatINR(sub.amount) : 'Free Trial'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#6B7280]">
                        Start: {new Date(sub.startDate).toLocaleDateString('en-IN')} · Expiry:{' '}
                        {sub.expiryDate || sub.endDate
                          ? new Date((sub.expiryDate ?? sub.endDate)!).toLocaleDateString('en-IN')
                          : '—'}
                        {sub.notes ? ` · ${sub.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setExtendTarget({ restaurantId: restId, name: restName, mode: 'TRIAL' });
                          setExtraDays('7');
                        }}
                      >
                        Extend Trial
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setExtendTarget({ restaurantId: restId, name: restName, mode: 'PAID' });
                          setExtraDays('30');
                        }}
                      >
                        Extend Paid
                      </Button>
                      {sub.status !== 'CANCELLED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:bg-rose-50"
                          onClick={() => setCancelTarget({ restaurantId: restId, name: restName })}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      )}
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
              <DialogTitle>Assign INR Subscription</DialogTitle>
              <DialogDescription>
                Assign Monthly (₹299), 6-Month (₹1,194), or Free Trial. Recorded in audit logs.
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
                      {r.name} ({r.slug})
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
                      setPlanCode(e.target.value as 'MONTHLY' | 'SIX_MONTHS' | 'TRIAL')
                    }
                    className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                  >
                    <option value="MONTHLY">Monthly Plan (₹299)</option>
                    <option value="SIX_MONTHS">6-Month Plan (₹1,194)</option>
                    <option value="TRIAL">Free Trial</option>
                  </select>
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
                          | 'EXPIRING'
                          | 'CANCELLED'
                          | 'EXPIRED'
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
              </div>
              <div>
                <label className="text-xs font-semibold">Reason / Notes</label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                  placeholder="Optional reason..."
                />
              </div>
              <Button
                type="button"
                variant="orange"
                className="w-full"
                disabled={!restaurantId || assignMutation.isPending}
                onClick={() => assignMutation.mutate()}
              >
                Save Assignment
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(extendTarget)} onOpenChange={(o) => !o && setExtendTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {extendTarget?.mode === 'TRIAL' ? 'Extend Free Trial' : 'Extend Subscription'} —{' '}
                {extendTarget?.name}
              </DialogTitle>
              <DialogDescription>
                Requires a reason for the Super Admin audit log.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Extra Days</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={extraDays}
                  onChange={(e) => setExtraDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Reason (Required)</label>
                <input
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                  placeholder="Reason for extension..."
                />
              </div>
              <Button
                type="button"
                variant="orange"
                className="w-full"
                disabled={extendReason.trim().length < 3 || extendMutation.isPending}
                onClick={() => extendMutation.mutate()}
              >
                Confirm Extension
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Subscription — {cancelTarget?.name}</DialogTitle>
              <DialogDescription>
                Historical data remains preserved. Enter a cancellation reason.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Cancellation Reason (Required)</label>
                <input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <Button
                type="button"
                variant="destructive"
                className="w-full"
                disabled={cancelReason.trim().length < 3 || cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                Confirm Cancellation
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
