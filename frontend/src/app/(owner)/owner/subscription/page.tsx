'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CreditCard,
  Gift,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { formatINR } from '@/lib/utils';
import { billingService } from '@/services/billing.service';
import { OnlineGatewayProvider } from '@/types/operations';

export default function OwnerSubscriptionPage() {
  const queryClient = useQueryClient();
  const [provider, setProvider] = React.useState<OnlineGatewayProvider>('RAZORPAY');
  const [checkoutInfo, setCheckoutInfo] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const subQuery = useQuery({
    queryKey: ['owner', 'subscription'],
    queryFn: () => billingService.getOwnerSubscription(),
  });

  const checkoutMutation = useMutation({
    mutationFn: (planCode: 'MONTHLY' | 'SIX_MONTHS') =>
      billingService.createSubscriptionCheckout({
        planCode,
        provider,
        idempotencyKey: `owner-sub-${planCode}-${Date.now()}`,
      }),
    onSuccess: async (res) => {
      setActionError(null);
      setCheckoutInfo(
        `Payment order ${res.gatewayOrder.providerOrderId} created via ${res.gatewayOrder.provider} for ${formatINR(res.payment.amount)}. Complete checkout in the ${res.gatewayOrder.provider} widget to activate your subscription.`
      );
      await queryClient.invalidateQueries({ queryKey: ['owner', 'subscription'] });
    },
    onError: (e) => {
      setCheckoutInfo(null);
      setActionError(extractApiErrorMessage(e));
    },
  });

  const data = subQuery.data;
  const sub = data?.subscription;
  const comparison = data?.comparison;
  const gatewayStatus = data?.paymentGatewayStatus;
  const selectedProviderConfigured =
    provider === 'RAZORPAY'
      ? gatewayStatus?.providers?.RAZORPAY?.configured
      : gatewayStatus?.providers?.CASHFREE?.configured;

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.RESTAURANT_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Restaurant Subscription & Plan"
          description="Simple Indian Rupee (₹) pricing for your restaurant with full access to every Smart Restaurant OS feature."
          badge={<Badge variant="orange">INR (₹) Plan</Badge>}
        />

        {subQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={4} />
        ) : subQuery.error ? (
          <ErrorState
            message={extractApiErrorMessage(subQuery.error)}
            onRetry={() => void subQuery.refetch()}
          />
        ) : data && sub ? (
          <>
            {/* Status Banner */}
            {data.bannerMessage && (
              <div
                className={`flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm font-medium ${
                  sub.status === 'TRIALING'
                    ? 'border-blue-200 bg-blue-50 text-blue-900'
                    : sub.status === 'EXPIRING'
                      ? 'border-amber-200 bg-amber-50 text-amber-900'
                      : 'border-rose-200 bg-rose-50 text-rose-900'
                }`}
              >
                {sub.status === 'TRIALING' ? (
                  <Gift className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                )}
                <div>
                  <p className="font-bold">{data.bannerMessage}</p>
                  {sub.status === 'EXPIRED' && (
                    <p className="mt-0.5 text-xs opacity-90">
                      Your historical menus, orders, and invoices remain safely preserved and
                      readable. Subscribe below to resume creating new items and orders.
                    </p>
                  )}
                </div>
              </div>
            )}

            {actionError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
                {actionError}
              </div>
            )}
            {checkoutInfo && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
                {checkoutInfo}
              </div>
            )}

            {/* Current Subscription Summary */}
            <Card className="border-[#E5E7EB] bg-white">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">Current Subscription Overview</CardTitle>
                    <CardDescription>
                      Your restaurant&apos;s active billing status and renewal schedule
                    </CardDescription>
                  </div>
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
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Current Plan</p>
                  <p className="mt-1 text-base font-extrabold text-[#111827]">{sub.planName}</p>
                  <p className="text-xs text-slate-500">
                    {sub.amount > 0 ? formatINR(sub.amount) : 'Free Trial'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">
                    {sub.status === 'TRIALING' ? 'Trial Remaining' : 'Days Remaining'}
                  </p>
                  <p className="mt-1 text-base font-extrabold text-[#111827]">
                    {sub.status === 'TRIALING'
                      ? `${sub.trialRemainingDays} day(s)`
                      : `${sub.daysRemaining} day(s)`}
                  </p>
                  <p className="text-xs text-slate-500">Server-verified</p>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Start Date</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-[#111827]">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {new Date(sub.startDate).toLocaleDateString('en-IN')}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Expiry Date</p>
                  <p className="mt-1 text-sm font-bold text-[#111827]">
                    {sub.expiryDate
                      ? new Date(sub.expiryDate).toLocaleDateString('en-IN')
                      : '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
                  <p className="text-[11px] font-semibold text-slate-500">Next Renewal Date</p>
                  <p className="mt-1 text-sm font-bold text-[#111827]">
                    {sub.nextRenewalDate
                      ? new Date(sub.nextRenewalDate).toLocaleDateString('en-IN')
                      : 'Not scheduled'}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Gateway selector + Sandbox Notice */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white px-4 py-3">
              <div className="flex items-center gap-2 text-xs">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span className="font-semibold text-[#111827]">Payment Gateway (INR):</span>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as OnlineGatewayProvider)}
                  className="rounded-lg border border-[#E5E7EB] bg-slate-50 px-2.5 py-1 text-xs font-semibold"
                >
                  <option value="RAZORPAY">Razorpay (INR)</option>
                  <option value="CASHFREE">Cashfree (INR)</option>
                </select>
              </div>
              {!selectedProviderConfigured && (
                <Badge variant="yellow">
                  {provider} sandbox/credentials not configured on server — contact Super Admin
                </Badge>
              )}
            </div>

            {/* Two Plan Cards */}
            <div className="grid gap-5 lg:grid-cols-2">
              {/* Monthly Plan */}
              <Card className="flex flex-col justify-between border-[#E5E7EB] bg-white">
                <div>
                  <CardHeader>
                    <Badge variant="default" className="w-fit">
                      MONTHLY — ₹299/month
                    </Badge>
                    <CardTitle className="mt-2 text-xl">Monthly Plan</CardTitle>
                    <CardDescription>
                      Flexible monthly billing for one restaurant with full Smart Restaurant OS
                      features.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-2xl bg-slate-50 p-4">
                      <span className="text-3xl font-black text-[#111827]">{formatINR(299)}</span>
                      <span className="ml-1 text-sm text-[#6B7280]">/ month</span>
                    </div>
                    <ul className="space-y-2 text-xs text-[#374151]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        One restaurant · Renews monthly
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        All modules included (QR Ordering, KDS, Tables, Billing, Analytics)
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        No table, staff or menu item restrictions
                      </li>
                    </ul>
                  </CardContent>
                </div>
                <CardContent className="pt-0">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={checkoutMutation.isPending}
                    onClick={() => checkoutMutation.mutate('MONTHLY')}
                  >
                    {sub.status === 'ACTIVE' || sub.status === 'EXPIRING'
                      ? 'Renew Monthly — ₹299'
                      : 'Subscribe Monthly — ₹299'}
                  </Button>
                </CardContent>
              </Card>

              {/* 6-Month Plan */}
              <Card className="flex flex-col justify-between border-2 border-orange-400 bg-gradient-to-br from-orange-50/70 via-white to-amber-50/40">
                <div>
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <Badge variant="orange">
                        <Sparkles className="mr-1 h-3 w-3" />
                        6 MONTHS — ₹1,194 for six months (₹199/month)
                      </Badge>
                      <Badge variant="green">Save ₹{comparison?.savings ?? 600}</Badge>
                    </div>
                    <CardTitle className="mt-2 text-xl">6-Month Plan</CardTitle>
                    <CardDescription>
                      Best value for one restaurant. Pay {formatINR(1194)} upfront for 6 full
                      months.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-2xl border border-orange-200 bg-white p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                          <span className="text-3xl font-black text-[#111827]">
                            {formatINR(1194)}
                          </span>
                          <span className="ml-1.5 text-sm text-[#6B7280]">for 6 months</span>
                        </div>
                        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                          {formatINR(199)}/month
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">
                        Monthly payment: {formatINR(299)} × 6 = {formatINR(1794)} · Six-month
                        payment: <span className="font-bold">{formatINR(1194)}</span> ·{' '}
                        <span className="font-bold text-emerald-700">
                          Savings: {formatINR(comparison?.savings ?? 600)}
                        </span>
                      </p>
                    </div>

                    <ul className="space-y-2 text-xs text-[#374151]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-orange-600" />
                        One restaurant · Renews every 6 months
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-orange-600" />
                        Full Smart Restaurant OS feature access
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-orange-600" />
                        Save ₹600 immediately compared to monthly billing
                      </li>
                    </ul>
                  </CardContent>
                </div>
                <CardContent className="pt-0">
                  <Button
                    type="button"
                    variant="orange"
                    className="w-full"
                    disabled={checkoutMutation.isPending}
                    onClick={() => checkoutMutation.mutate('SIX_MONTHS')}
                  >
                    {sub.status === 'ACTIVE' || sub.status === 'EXPIRING'
                      ? 'Renew 6-Month Plan — ₹1,194'
                      : 'Subscribe 6-Month Plan — ₹1,194'}
                  </Button>
                </CardContent>
              </Card>
            </div>

            {/* Payment History */}
            <Card className="border-[#E5E7EB] bg-white">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CreditCard className="h-4 w-4 text-emerald-600" />
                  Subscription Payment History (INR)
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.paymentHistory.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#6B7280]">
                    No subscription payments recorded yet.
                  </p>
                ) : (
                  data.paymentHistory.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-[#111827]">{p.planName}</p>
                        <p className="text-[#6B7280]">
                          {p.provider} · {new Date(p.createdAt).toLocaleDateString('en-IN')}
                          {p.providerPaymentId ? ` · Ref: ${p.providerPaymentId}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-[#111827]">
                          {formatINR(p.amount)}
                        </span>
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
          </>
        ) : null}
      </div>
    </ProtectedRoute>
  );
}
