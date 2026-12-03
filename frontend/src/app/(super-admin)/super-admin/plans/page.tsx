'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Gift,
  IndianRupee,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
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
import { formatINR } from '@/lib/utils';
import { adminService } from '@/services/admin.service';
import { SubscriptionPlanRecord } from '@/types/operations';

const STATUS_BADGE_MAP: Record<string, 'green' | 'default' | 'yellow' | 'red' | 'neutral'> = {
  ACTIVE: 'green',
  TRIALING: 'default',
  EXPIRING: 'yellow',
  EXPIRED: 'red',
  CANCELLED: 'neutral',
  PAST_DUE: 'red',
};

export default function SuperAdminPlansPage() {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = React.useState<string | null>(null);

  // Plan editor dialog state (INR only, no table/staff/menu limits)
  const [editPlan, setEditPlan] = React.useState<SubscriptionPlanRecord | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editAmount, setEditAmount] = React.useState('299');

  // Free Trial Config state (override until user edits)
  const [trialEnabledOverride, setTrialEnabledOverride] = React.useState<boolean | null>(null);
  const [trialDaysOverride, setTrialDaysOverride] = React.useState<string | null>(null);

  // Subscriptions filter & search
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [searchTerm, setSearchTerm] = React.useState('');

  // Action modals: Assign / Extend Trial / Extend Paid / Cancel
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [assignRestaurantId, setAssignRestaurantId] = React.useState('');
  const [assignPlanCode, setAssignPlanCode] = React.useState<'MONTHLY' | 'SIX_MONTHS' | 'TRIAL'>(
    'MONTHLY'
  );
  const [assignStatus, setAssignStatus] = React.useState<
    'ACTIVE' | 'TRIALING' | 'EXPIRING' | 'EXPIRED' | 'CANCELLED' | 'PAST_DUE'
  >('ACTIVE');
  const [assignNotes, setAssignNotes] = React.useState('');

  const [extendTarget, setExtendTarget] = React.useState<{
    restaurantId: string;
    restaurantName: string;
    mode: 'TRIAL' | 'PAID';
  } | null>(null);
  const [extendDays, setExtendDays] = React.useState('7');
  const [extendReason, setExtendReason] = React.useState('');

  const [cancelTarget, setCancelTarget] = React.useState<{
    restaurantId: string;
    restaurantName: string;
  } | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');

  const plansQuery = useQuery({
    queryKey: ['admin', 'plans-dashboard'],
    queryFn: () => adminService.getPlansDashboard(),
  });

  const subsQuery = useQuery({
    queryKey: ['admin', 'subscriptions', statusFilter, searchTerm],
    queryFn: () =>
      adminService.listSubscriptions({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: searchTerm.trim() || undefined,
      }),
  });

  const expiringQuery = useQuery({
    queryKey: ['admin', 'subscriptions', 'expiring-7d'],
    queryFn: () => adminService.listSubscriptions({ expiringWithinDays: 7 }),
  });

  const paymentsQuery = useQuery({
    queryKey: ['admin', 'subscription-payments'],
    queryFn: () => adminService.listSubscriptionPayments({ page: 1, limit: 15 }),
  });

  const restaurantsQuery = useQuery({
    queryKey: ['admin', 'restaurants', 'for-plan-assign'],
    queryFn: () => adminService.listRestaurants({ limit: 100 }),
  });

  const trialStats = plansQuery.data?.freeTrialConfig;
  const trialEnabled = trialEnabledOverride ?? trialStats?.enabled ?? true;
  const trialDays = trialDaysOverride ?? String(trialStats?.durationDays ?? 14);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'plans-dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'subscriptions'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'subscription-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
    ]);
  };

  const updatePlanMutation = useMutation({
    mutationFn: () =>
      adminService.updatePlan(editPlan!.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        amount: Number(editAmount),
      }),
    onSuccess: async () => {
      setEditPlan(null);
      setActionError(null);
      setActionSuccess('Subscription plan updated in INR.');
      await invalidateAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const updateTrialMutation = useMutation({
    mutationFn: () =>
      adminService.updateTrialConfig({
        enabled: trialEnabled,
        durationDays: Math.max(1, Number(trialDays) || 14),
      }),
    onSuccess: async () => {
      setTrialEnabledOverride(null);
      setTrialDaysOverride(null);
      setActionError(null);
      setActionSuccess('Free trial configuration saved.');
      await invalidateAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const assignMutation = useMutation({
    mutationFn: () =>
      adminService.assignSubscription({
        restaurantId: assignRestaurantId,
        planCode: assignPlanCode,
        status: assignStatus,
        notes: assignNotes.trim() || undefined,
      }),
    onSuccess: async () => {
      setAssignOpen(false);
      setAssignNotes('');
      setActionError(null);
      setActionSuccess('Subscription assigned and recorded in audit logs.');
      await invalidateAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const extendMutation = useMutation({
    mutationFn: () =>
      extendTarget!.mode === 'TRIAL'
        ? adminService.extendTrial(extendTarget!.restaurantId, {
            extraDays: Number(extendDays),
            reason: extendReason.trim(),
          })
        : adminService.extendPaidSubscription(extendTarget!.restaurantId, {
            extraDays: Number(extendDays),
            reason: extendReason.trim(),
          }),
    onSuccess: async () => {
      setExtendTarget(null);
      setExtendReason('');
      setActionError(null);
      setActionSuccess('Subscription extended and logged.');
      await invalidateAll();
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
      setActionSuccess('Subscription cancelled and logged.');
      await invalidateAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const plans = plansQuery.data?.plans ?? [];
  const monthlyPlan = plans.find((p) => p.code === 'MONTHLY');
  const sixMonthPlan = plans.find((p) => p.code === 'SIX_MONTHS');
  const comparison = plansQuery.data?.comparison ?? {
    currency: 'INR',
    monthlyPrice: monthlyPlan?.amount ?? 299,
    sixMonthMonthlyTotal: (monthlyPlan?.amount ?? 299) * 6,
    sixMonthPrice: sixMonthPlan?.amount ?? 1194,
    sixMonthEffectiveMonthly: sixMonthPlan?.effectiveMonthlyAmount ?? 199,
    savings: (monthlyPlan?.amount ?? 299) * 6 - (sixMonthPlan?.amount ?? 1194),
  };
  const allSubs = subsQuery.data ?? [];
  const expiringSubs = expiringQuery.data ?? [];
  const paymentItems = paymentsQuery.data?.items ?? [];
  const totalCollectedInr = paymentsQuery.data?.meta?.totalCollectedInr ?? 0;

  const activePaidCount = allSubs.filter(
    (s) => (s.status === 'ACTIVE' || s.status === 'EXPIRING') && s.planCode !== 'TRIAL'
  ).length;

  const openPlanEditor = (plan: SubscriptionPlanRecord) => {
    setEditPlan(plan);
    setEditName(plan.name);
    setEditDescription(plan.description ?? '');
    setEditAmount(String(plan.amount ?? plan.monthlyPrice));
  };

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_SETTINGS_MANAGE]}
    >
      <div className="space-y-6">
        <PageHeader
          title="INR Subscription Plans & Free Trial"
          description="Simple per-restaurant Indian Rupee (₹) pricing with full platform access and configurable free trials."
          badge={<Badge variant="orange">INR (₹) SaaS Billing</Badge>}
          actions={
            <Button variant="orange" size="sm" onClick={() => setAssignOpen(true)}>
              <Plus className="h-4 w-4" />
              Assign Subscription
            </Button>
          }
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {actionError}
          </div>
        )}
        {actionSuccess && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700">
            {actionSuccess}
          </div>
        )}

        {/* 1. Subscription Overview */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="border-blue-100 bg-gradient-to-br from-blue-50/90 to-white">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-slate-500">Active Paid Restaurants</p>
                <p className="mt-1 text-2xl font-extrabold text-[#111827]">{activePaidCount}</p>
                <p className="mt-1 text-[11px] text-blue-700">Monthly & 6-Month plans</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white">
                <CheckCircle2 className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>

          <Card className="border-indigo-100 bg-gradient-to-br from-indigo-50/90 to-white">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-slate-500">Restaurants on Free Trial</p>
                <p className="mt-1 text-2xl font-extrabold text-[#111827]">
                  {trialStats?.activeTrialCount ?? 0}
                </p>
                <p className="mt-1 text-[11px] text-indigo-700">
                  {trialStats?.expiringSoonTrialCount ?? 0} expiring soon
                </p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white">
                <Gift className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>

          <Card className="border-amber-100 bg-gradient-to-br from-amber-50/90 to-white">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-slate-500">Expiring Within 7 Days</p>
                <p className="mt-1 text-2xl font-extrabold text-[#111827]">
                  {expiringSubs.length}
                </p>
                <p className="mt-1 text-[11px] text-amber-700">Upcoming renewals</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500 text-white">
                <CalendarClock className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>

          <Card className="border-emerald-100 bg-gradient-to-br from-emerald-50/90 to-white">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-semibold text-slate-500">Collected Subscription Revenue</p>
                <p className="mt-1 text-2xl font-extrabold text-[#111827]">
                  {formatINR(totalCollectedInr)}
                </p>
                <p className="mt-1 text-[11px] text-emerald-700">Verified INR settlements</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <IndianRupee className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        </section>

        {/* 2 & 3. Monthly Plan Card + Six-Month Plan Card */}
        {plansQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={2} />
        ) : plansQuery.error ? (
          <ErrorState
            message={extractApiErrorMessage(plansQuery.error)}
            onRetry={() => void plansQuery.refetch()}
          />
        ) : (
          <section className="grid gap-5 lg:grid-cols-2">
            {/* Monthly Plan Card */}
            {monthlyPlan && (
              <Card className="border-[#E5E7EB] bg-white shadow-xs">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <Badge variant="default">MONTHLY · 1 MONTH</Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openPlanEditor(monthlyPlan)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                  <CardTitle className="mt-2 text-xl text-[#111827]">{monthlyPlan.name}</CardTitle>
                  <CardDescription>{monthlyPlan.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-black text-[#111827]">
                        {formatINR(monthlyPlan.amount)}
                      </span>
                      <span className="text-sm font-medium text-[#6B7280]">/ month</span>
                    </div>
                    <p className="mt-1 text-xs text-[#6B7280]">
                      One restaurant · Renews monthly · No table, staff or menu item limits
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-[#374151]">
                    {(monthlyPlan.features ?? []).map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {/* 6-Month Plan Card (Best Value) */}
            {sixMonthPlan && (
              <Card className="relative overflow-hidden border-2 border-orange-400 bg-gradient-to-br from-orange-50/70 via-white to-amber-50/50 shadow-sm">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="orange">
                        <Sparkles className="mr-1 h-3 w-3" />
                        BEST VALUE · 6 MONTHS
                      </Badge>
                      <Badge variant="green">Save {formatINR(comparison.savings)}</Badge>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openPlanEditor(sixMonthPlan)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  </div>
                  <CardTitle className="mt-2 text-xl text-[#111827]">
                    {sixMonthPlan.name}
                  </CardTitle>
                  <CardDescription>{sixMonthPlan.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-2xl border border-orange-200 bg-white p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <span className="text-3xl font-black text-[#111827]">
                          {formatINR(sixMonthPlan.amount)}
                        </span>
                        <span className="ml-1.5 text-sm font-semibold text-[#6B7280]">
                          upfront for 6 months
                        </span>
                      </div>
                      <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                        Effective {formatINR(sixMonthPlan.effectiveMonthlyAmount)}/month
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-orange-50/80 p-2.5 text-xs">
                      <div>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase">
                          Monthly × 6
                        </p>
                        <p className="font-bold text-slate-700 line-through">
                          {formatINR(comparison.monthlyPrice)} × 6 ={' '}
                          {formatINR(comparison.sixMonthMonthlyTotal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase">
                          6-Month Payment
                        </p>
                        <p className="font-extrabold text-[#111827]">
                          {formatINR(comparison.sixMonthPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-semibold text-emerald-700 uppercase">
                          Savings
                        </p>
                        <p className="font-extrabold text-emerald-700">
                          {formatINR(comparison.savings)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-[#374151]">
                    {(sixMonthPlan.features ?? []).map((feat) => (
                      <li key={feat} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </section>
        )}

        {/* 4. Separate FREE TRIAL CONFIGURATION Section */}
        <Card className="border-indigo-200 bg-white">
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Badge variant="purple">FREE TRIAL CONFIGURATION</Badge>
                <CardTitle className="mt-2 text-lg">Restaurant Free Trial Settings</CardTitle>
                <CardDescription>
                  Assigned once per restaurant on registration (not per user). Toggle availability
                  and customize the exact trial duration in days.
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={trialEnabled ? 'green' : 'red'}>
                  {trialEnabled ? 'Free Trial Enabled' : 'Free Trial Disabled'}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-6 p-5 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] bg-slate-50/70 p-4">
                <div>
                  <p className="text-sm font-bold text-[#111827]">
                    Enable Free Trial for New Restaurants
                  </p>
                  <p className="text-xs text-[#6B7280]">
                    When disabled, newly registered restaurants are directed to select a paid INR
                    plan immediately.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={trialEnabled}
                  onClick={() => setTrialEnabledOverride(!trialEnabled)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    trialEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                      trialEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-[#111827]">
                  Trial Duration (Days)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[7, 14, 15, 30].map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      size="sm"
                      variant={Number(trialDays) === preset ? 'orange' : 'outline'}
                      onClick={() => setTrialDaysOverride(String(preset))}
                    >
                      {preset} Days
                    </Button>
                  ))}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={trialDays}
                      onChange={(e) => setTrialDaysOverride(e.target.value)}
                      className="w-28 rounded-xl border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm font-semibold"
                      placeholder="Custom"
                    />
                    <span className="text-xs text-[#6B7280]">days</span>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="orange"
                disabled={updateTrialMutation.isPending || Number(trialDays) < 1}
                onClick={() => updateTrialMutation.mutate()}
              >
                {updateTrialMutation.isPending ? 'Saving...' : 'Save Free Trial Configuration'}
              </Button>
            </div>

            <div className="space-y-3 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs">
              <p className="font-bold text-indigo-950">Live Trial Telemetry</p>
              <div className="flex justify-between">
                <span className="text-slate-600">Current Configuration:</span>
                <span className="font-bold text-[#111827]">
                  {trialStats?.enabled ? `${trialStats.durationDays} days` : 'Disabled'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Active Trial Restaurants:</span>
                <span className="font-bold text-indigo-700">
                  {trialStats?.activeTrialCount ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Expiring Within 5 Days:</span>
                <span className="font-bold text-amber-700">
                  {trialStats?.expiringSoonTrialCount ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Expired Trials:</span>
                <span className="font-bold text-rose-700">
                  {trialStats?.expiredTrialCount ?? 0}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 5. Active Restaurant Subscriptions */}
        <Card className="border-[#E5E7EB] bg-white">
          <CardHeader className="pb-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <Users className="h-5 w-5 text-blue-600" />
                  Restaurant Subscriptions
                </CardTitle>
                <CardDescription>
                  Search by restaurant name, filter lifecycle statuses, and perform audited actions.
                </CardDescription>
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

            <div className="mt-3 flex flex-wrap gap-1.5">
              {['ALL', 'TRIALING', 'ACTIVE', 'EXPIRING', 'EXPIRED', 'CANCELLED', 'PAST_DUE'].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      statusFilter === st
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 p-5 pt-0">
            {subsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={3} />
            ) : allSubs.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#6B7280]">
                No matching restaurant subscriptions found.
              </p>
            ) : (
              allSubs.map((sub) => {
                const restObj =
                  typeof sub.restaurantId === 'object' ? sub.restaurantId : null;
                const restId = restObj?._id ?? String(sub.restaurantId);
                const restName = restObj?.name ?? restId;
                return (
                  <div
                    key={sub.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">{restName}</span>
                        <Badge variant="purple">{sub.planName ?? sub.planCode}</Badge>
                        <Badge variant={STATUS_BADGE_MAP[sub.status] ?? 'neutral'}>
                          {sub.status}
                        </Badge>
                        <span className="text-xs font-bold text-emerald-700">
                          {sub.amount && sub.amount > 0 ? formatINR(sub.amount) : 'Free Trial'}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B7280]">
                        Start: {new Date(sub.startDate).toLocaleDateString('en-IN')} · Expiry:{' '}
                        {sub.expiryDate || sub.endDate
                          ? new Date((sub.expiryDate ?? sub.endDate)!).toLocaleDateString('en-IN')
                          : '—'}{' '}
                        {typeof sub.daysRemaining === 'number' && sub.daysRemaining > 0
                          ? `(${sub.daysRemaining} days left)`
                          : ''}
                      </p>
                      {sub.notes && (
                        <p className="text-[11px] text-slate-500">Note: {sub.notes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setExtendTarget({
                            restaurantId: restId,
                            restaurantName: restName,
                            mode: 'TRIAL',
                          });
                          setExtendDays('7');
                        }}
                      >
                        Extend Trial
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setExtendTarget({
                            restaurantId: restId,
                            restaurantName: restName,
                            mode: 'PAID',
                          });
                          setExtendDays('30');
                        }}
                      >
                        Extend Paid
                      </Button>
                      {sub.status !== 'CANCELLED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() =>
                            setCancelTarget({ restaurantId: restId, restaurantName: restName })
                          }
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

        {/* 6 & 7. Upcoming Expirations + Recent Subscription Payments */}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card className="border-[#E5E7EB] bg-white">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Upcoming Expirations (Next 7 Days)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {expiringSubs.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B7280]">
                  No subscriptions expiring in the next 7 days.
                </p>
              ) : (
                expiringSubs.map((sub) => {
                  const restObj =
                    typeof sub.restaurantId === 'object' ? sub.restaurantId : null;
                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50/50 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#111827]">
                          {restObj?.name ?? String(sub.restaurantId)}
                        </p>
                        <p className="text-[#6B7280]">
                          {sub.planName ?? sub.planCode} ·{' '}
                          {sub.expiryDate
                            ? new Date(sub.expiryDate).toLocaleDateString('en-IN')
                            : '—'}
                        </p>
                      </div>
                      <Badge variant="yellow">{sub.daysRemaining ?? 0}d left</Badge>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card className="border-[#E5E7EB] bg-white">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CreditCard className="h-4 w-4 text-emerald-600" />
                Recent Subscription Payments (INR)
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {paymentItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#6B7280]">
                  No subscription payments recorded yet.
                </p>
              ) : (
                paymentItems.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#111827]">
                        {p.restaurant?.name ?? 'Restaurant'} · {p.planName}
                      </p>
                      <p className="text-[#6B7280]">
                        {p.provider} · {new Date(p.createdAt).toLocaleDateString('en-IN')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-[#111827]">{formatINR(p.amount)}</p>
                      <Badge
                        variant={
                          p.status === 'PAID'
                            ? 'green'
                            : p.status === 'FAILED'
                              ? 'red'
                              : 'yellow'
                        }
                      >
                        {p.status}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Edit Plan Modal */}
        <Dialog open={Boolean(editPlan)} onOpenChange={(o) => !o && setEditPlan(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit {editPlan?.name} (INR)</DialogTitle>
              <DialogDescription>
                Update plan pricing in Indian Rupees (₹). All paid plans include full platform
                features with no table, staff or menu item limits.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Plan Name</label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Amount (INR ₹)</label>
                <input
                  type="number"
                  min={1}
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <Button
                type="button"
                variant="orange"
                className="w-full"
                disabled={updatePlanMutation.isPending}
                onClick={() => updatePlanMutation.mutate()}
              >
                Save INR Plan
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Assign Subscription Modal */}
        <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Assign Restaurant Subscription</DialogTitle>
              <DialogDescription>
                Manually assign Monthly (₹299), 6-Month (₹1,194), or Free Trial with audit logging.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Restaurant</label>
                <select
                  value={assignRestaurantId}
                  onChange={(e) => setAssignRestaurantId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Select restaurant...</option>
                  {(restaurantsQuery.data?.items ?? []).map((r) => (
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
                    value={assignPlanCode}
                    onChange={(e) =>
                      setAssignPlanCode(e.target.value as 'MONTHLY' | 'SIX_MONTHS' | 'TRIAL')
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
                    value={assignStatus}
                    onChange={(e) =>
                      setAssignStatus(
                        e.target.value as
                          | 'ACTIVE'
                          | 'TRIALING'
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
              </div>
              <div>
                <label className="text-xs font-semibold">Audit Reason / Notes</label>
                <input
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="Reason for manual assignment..."
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <Button
                type="button"
                variant="orange"
                className="w-full"
                disabled={!assignRestaurantId || assignMutation.isPending}
                onClick={() => assignMutation.mutate()}
              >
                Confirm Assignment
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Extend Trial / Paid Modal */}
        <Dialog open={Boolean(extendTarget)} onOpenChange={(o) => !o && setExtendTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {extendTarget?.mode === 'TRIAL' ? 'Extend Free Trial' : 'Extend Paid Subscription'}{' '}
                — {extendTarget?.restaurantName}
              </DialogTitle>
              <DialogDescription>
                All extensions require a documented reason and are recorded in audit logs.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Extra Days</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={extendDays}
                  onChange={(e) => setExtendDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Reason (Required)</label>
                <input
                  value={extendReason}
                  onChange={(e) => setExtendReason(e.target.value)}
                  placeholder="e.g. Onboarding assistance / payment settlement delay"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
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

        {/* Cancel Subscription Modal */}
        <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Cancel Subscription — {cancelTarget?.restaurantName}</DialogTitle>
              <DialogDescription>
                Historical restaurant records remain preserved. Provide a cancellation reason for
                the audit log.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold">Cancellation Reason (Required)</label>
                <input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for cancellation..."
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
