'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChefHat,
  Circle,
  ClipboardList,
  CreditCard,
  DollarSign,
  HandPlatter,
  QrCode,
  Receipt,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { APP_ROUTES } from '@/constants/routes';
import { useOperationsSocket } from '@/hooks/use-operations-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { analyticsService } from '@/services/analytics.service';
import { billingService } from '@/services/billing.service';
import { operationsService } from '@/services/operations.service';

const OwnerRevenueChart = dynamic(
  () => import('@/components/charts/owner-revenue-chart').then((m) => m.OwnerRevenueChart),
  {
    ssr: false,
    loading: () => <div className="h-[250px] w-full animate-pulse rounded-xl bg-[#F8FAFC]" />,
  }
);

export default function OwnerDashboardPage() {
  const { activeMembership, hasPermission } = useAuth();
  const { connected } = useOperationsSocket();

  const overviewQuery = useQuery({
    queryKey: ['analytics-overview', '7d'],
    queryFn: () => analyticsService.getOverview({ range: '7d' }),
    refetchInterval: connected ? 30000 : 12000,
  });

  const entitlementsQuery = useQuery({
    queryKey: ['restaurant-entitlements'],
    queryFn: () => operationsService.getRestaurantEntitlements(),
  });

  const subscriptionQuery = useQuery({
    queryKey: ['owner', 'subscription'],
    queryFn: () => billingService.getOwnerSubscription(),
  });

  const overview = overviewQuery.data;
  const currency = overview?.currency ?? 'INR';

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.RESTAURANT_READ]}>
      <div className="space-y-6">
        {subscriptionQuery.data?.subscription &&
          (subscriptionQuery.data.bannerMessage ||
            subscriptionQuery.data.subscription.status === 'EXPIRED' ||
            subscriptionQuery.data.subscription.status === 'CANCELLED') && (
            <div
              role="alert"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-sm font-medium ${
                subscriptionQuery.data.subscription.status === 'TRIALING'
                  ? 'border-blue-200 bg-blue-50 text-blue-900'
                  : subscriptionQuery.data.subscription.status === 'EXPIRING'
                    ? 'border-amber-200 bg-amber-50 text-amber-950'
                    : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-bold">
                    {subscriptionQuery.data.subscription.status === 'EXPIRED' ||
                    subscriptionQuery.data.subscription.status === 'CANCELLED'
                      ? 'Your subscription has ended'
                      : subscriptionQuery.data.bannerMessage}
                  </p>
                  {(subscriptionQuery.data.subscription.status === 'EXPIRED' ||
                    subscriptionQuery.data.subscription.status === 'CANCELLED') && (
                    <p className="mt-0.5 text-xs opacity-90">
                      {subscriptionQuery.data.bannerMessage ||
                        'Your subscription has expired or been cancelled. Subscribe or renew to restore QR ordering and kitchen operations.'}
                    </p>
                  )}
                  {subscriptionQuery.data.subscription.expiryDate && (
                    <p className="mt-0.5 text-xs opacity-85">
                      Expiry:{' '}
                      {new Date(subscriptionQuery.data.subscription.expiryDate).toLocaleDateString(
                        'en-IN'
                      )}
                    </p>
                  )}
                </div>
              </div>
              <Button
                size="sm"
                variant={
                  subscriptionQuery.data.subscription.status === 'EXPIRED' ||
                  subscriptionQuery.data.subscription.status === 'CANCELLED'
                    ? 'orange'
                    : 'outline'
                }
                asChild
              >
                <Link href={APP_ROUTES.OWNER_SUBSCRIPTION}>
                  <CreditCard className="h-3.5 w-3.5" />
                  {subscriptionQuery.data.subscription.status === 'EXPIRED' ||
                  subscriptionQuery.data.subscription.status === 'CANCELLED'
                    ? 'Renew Subscription'
                    : 'Manage Subscription'}
                </Link>
              </Button>
            </div>
          )}

        <PageHeader
          title={`${activeMembership?.restaurantName ?? 'Restaurant'} Operations`}
          description="Live tenant revenue, active dine-in orders, kitchen status, and onboarding progress."
          badge={
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={connected ? 'green' : 'yellow'}>
                {connected ? 'Realtime Connected' : 'Sync Polling'}
              </Badge>
              {entitlementsQuery.data?.subscription && (
                <Badge
                  variant={
                    entitlementsQuery.data.subscription.status === 'ACTIVE'
                      ? 'purple'
                      : entitlementsQuery.data.inGracePeriod
                        ? 'yellow'
                        : 'default'
                  }
                >
                  {entitlementsQuery.data.subscription.planCode} ·{' '}
                  {entitlementsQuery.data.subscription.status}
                </Badge>
              )}
            </div>
          }
          actions={
            <div className="flex flex-wrap gap-2">
              {hasPermission(PERMISSIONS.KITCHEN_READ) && (
                <Button variant="outline" size="sm" asChild>
                  <Link href={APP_ROUTES.KITCHEN_DASHBOARD}>
                    <ChefHat className="h-4 w-4" />
                    Open KDS
                  </Link>
                </Button>
              )}
              {hasPermission(PERMISSIONS.ANALYTICS_READ) && (
                <Button size="sm" asChild>
                  <Link href={APP_ROUTES.OWNER_ANALYTICS}>
                    <BarChart3 className="h-4 w-4" />
                    Full Analytics
                  </Link>
                </Button>
              )}
            </div>
          }
        />

        {overviewQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={5} />
        ) : overviewQuery.error ? (
          <ErrorState
            message={extractApiErrorMessage(overviewQuery.error)}
            onRetry={() => void overviewQuery.refetch()}
          />
        ) : overview ? (
          <>
            {/* Live KPIs */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Collected Paid Revenue (7d)"
                value={`${currency} ${overview.kpis.collectedPaidRevenue.toFixed(2)}`}
                subtitle={`Unpaid open: ${currency} ${overview.kpis.unpaidOrdersValue.toFixed(2)}`}
                icon={DollarSign}
                accent="green"
              />
              <StatCard
                title="Active Orders (7d)"
                value={String(overview.kpis.totalOrders)}
                subtitle={`Avg Order: ${currency} ${overview.kpis.averageOrderValue.toFixed(2)}`}
                icon={ClipboardList}
                accent="blue"
              />
              <StatCard
                title="Occupied Tables"
                value={`${overview.kpis.occupiedTablesCount} / ${overview.kpis.activeTablesCount}`}
                subtitle={`${overview.kpis.activeSessionsCount} open dining sessions`}
                icon={QrCode}
                accent="orange"
              />
              <StatCard
                title="Guest Satisfaction"
                value={
                  overview.kpis.totalReviews > 0 ? `${overview.kpis.averageRating} ★` : 'No reviews'
                }
                subtitle={`${overview.kpis.pendingServiceRequestsCount} open service requests`}
                icon={Star}
                accent="pink"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* 7-Day Revenue & Order Volume Chart */}
              <Card className="lg:col-span-8">
                <CardHeader>
                  <CardTitle>7-Day Revenue vs Gross Order Value</CardTitle>
                  <CardDescription>
                    Real-time MongoDB aggregation separating settled paid revenue from open tabs.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {overview.dailySeries.length === 0 ? (
                    <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] text-xs text-[#64748B]">
                      No order transactions recorded in the past 7 days yet.
                    </div>
                  ) : (
                    <OwnerRevenueChart data={overview.dailySeries} />
                  )}
                </CardContent>
              </Card>

              {/* Guided Onboarding Checklist */}
              <Card className="lg:col-span-4">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
                      Launch Checklist
                    </span>
                    <Badge variant="purple">{overview.onboardingChecklist.percentage}%</Badge>
                  </CardTitle>
                  <CardDescription>
                    {overview.onboardingChecklist.completedCount} of{' '}
                    {overview.onboardingChecklist.totalCount} setup milestones done
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {overview.onboardingChecklist.steps.map((step) => (
                    <div
                      key={step.key}
                      className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-xs"
                    >
                      {step.completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-[#94A3B8]" />
                      )}
                      <span
                        className={
                          step.completed ? 'font-medium text-[#111827]' : 'text-[#64748B]'
                        }
                      >
                        {step.label}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Recent Orders */}
              <Card className="lg:col-span-7">
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Recent Dine-In Orders</CardTitle>
                    <CardDescription>Live ticket progression &amp; settlement status</CardDescription>
                  </div>
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={APP_ROUTES.OWNER_ORDERS}>
                      View All <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {overview.recentOrders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">
                      No orders placed yet in this window.
                    </p>
                  ) : (
                    overview.recentOrders.map((order) => (
                      <div
                        key={order.id}
                        className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#111827]">{order.orderNumber}</span>
                            <Badge variant="neutral">Table {order.tableNumber}</Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#64748B]">
                            {new Date(order.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              order.status === 'SERVED'
                                ? 'green'
                                : order.status === 'READY'
                                  ? 'purple'
                                  : order.status === 'CANCELLED'
                                    ? 'red'
                                    : 'orange'
                            }
                          >
                            {order.status}
                          </Badge>
                          <span className="font-bold text-[#111827]">
                            {currency} {order.totalAmount.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {/* Quick Operational Shortcuts & Top Sellers */}
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Top Selling Dishes &amp; Shortcuts</CardTitle>
                  <CardDescription>High-velocity dishes &amp; instant workspace jumps</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    {overview.topItems.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        Top-selling items appear once customer orders are placed.
                      </p>
                    ) : (
                      overview.topItems.slice(0, 5).map((item, idx) => (
                        <div
                          key={item.menuItemId}
                          className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[#111827]">
                            #{idx + 1} {item.itemName}
                          </span>
                          <span className="text-[#64748B]">
                            {item.quantitySold} sold ·{' '}
                            <strong className="text-[#111827]">
                              {currency} {item.grossSales.toFixed(2)}
                            </strong>
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    <Link
                      href={APP_ROUTES.OWNER_BILLING}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs transition-colors hover:bg-[#F8FAFC]"
                    >
                      <Receipt className="h-4 w-4 text-[#10B981]" />
                      <p className="mt-1.5 font-bold text-[#111827]">Billing &amp; Cash</p>
                    </Link>
                    <Link
                      href={APP_ROUTES.OWNER_SERVICE_REQUESTS}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs transition-colors hover:bg-[#F8FAFC]"
                    >
                      <HandPlatter className="h-4 w-4 text-[#EC4899]" />
                      <p className="mt-1.5 font-bold text-[#111827]">Service Queue</p>
                    </Link>
                    <Link
                      href={APP_ROUTES.OWNER_TEAM}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs transition-colors hover:bg-[#F8FAFC]"
                    >
                      <Users className="h-4 w-4 text-[#2563EB]" />
                      <p className="mt-1.5 font-bold text-[#111827]">Staff Team</p>
                    </Link>
                    <Link
                      href={APP_ROUTES.OWNER_TABLES}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs transition-colors hover:bg-[#F8FAFC]"
                    >
                      <QrCode className="h-4 w-4 text-[#F97316]" />
                      <p className="mt-1.5 font-bold text-[#111827]">Tables &amp; QR</p>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>

            {subscriptionQuery.data?.subscription && (
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <CreditCard className="h-4 w-4 text-[#F97316]" />
                      Restaurant Subscription &amp; Razorpay Billing
                    </CardTitle>
                    <CardDescription>
                      {subscriptionQuery.data.subscription.planName} · Status:{' '}
                      {subscriptionQuery.data.subscription.status}
                    </CardDescription>
                  </div>
                  <Button size="sm" variant="orange" asChild>
                    <Link href={APP_ROUTES.OWNER_SUBSCRIPTION}>
                      {['EXPIRED', 'CANCELLED', 'EXPIRING', 'TRIALING'].includes(
                        subscriptionQuery.data.subscription.status
                      )
                        ? 'Renew / Subscribe'
                        : 'Manage Subscription'}
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs">
                    <p className="text-[#64748B]">Current Plan</p>
                    <p className="mt-1 font-bold text-[#111827]">
                      {subscriptionQuery.data.subscription.planName}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs">
                    <p className="text-[#64748B]">Remaining Days</p>
                    <p className="mt-1 font-bold text-[#111827]">
                      {subscriptionQuery.data.subscription.status === 'TRIALING'
                        ? `${subscriptionQuery.data.subscription.trialRemainingDays} day(s) trial`
                        : `${subscriptionQuery.data.subscription.daysRemaining} day(s)`}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs">
                    <p className="text-[#64748B]">Start Date</p>
                    <p className="mt-1 font-bold text-[#111827]">
                      {new Date(subscriptionQuery.data.subscription.startDate).toLocaleDateString(
                        'en-IN'
                      )}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs">
                    <p className="text-[#64748B]">Expiry Date</p>
                    <p className="mt-1 font-bold text-[#111827]">
                      {subscriptionQuery.data.subscription.expiryDate
                        ? new Date(
                            subscriptionQuery.data.subscription.expiryDate
                          ).toLocaleDateString('en-IN')
                        : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs">
                    <p className="text-[#64748B]">Last Payment</p>
                    <p className="mt-1 font-bold text-[#111827]">
                      {subscriptionQuery.data.subscription.lastPaymentAmount &&
                      subscriptionQuery.data.subscription.lastPaymentAmount > 0
                        ? `₹${subscriptionQuery.data.subscription.lastPaymentAmount} · ${
                            subscriptionQuery.data.subscription.lastPaymentDate
                              ? new Date(
                                  subscriptionQuery.data.subscription.lastPaymentDate
                                ).toLocaleDateString('en-IN')
                              : 'Paid'
                          }`
                        : 'Free Trial / None'}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        ) : null}
      </div>
    </ProtectedRoute>
  );
}
