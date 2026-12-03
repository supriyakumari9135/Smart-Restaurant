'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, Building2, CreditCard } from 'lucide-react';
import * as React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminAnalyticsPage() {
  const [range, setRange] = React.useState<'7d' | '30d' | '90d'>('30d');

  const analyticsQuery = useQuery({
    queryKey: ['admin', 'platform-analytics', range],
    queryFn: () => adminService.getPlatformAnalytics(range),
  });

  const data = analyticsQuery.data;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_DASHBOARD_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Platform Analytics & Reports"
          description="Cross-tenant order volume, settled payment velocity, and top-performing restaurants."
          actions={
            <div className="flex gap-2">
              {(['7d', '30d', '90d'] as const).map((r) => (
                <Button
                  key={r}
                  type="button"
                  size="sm"
                  variant={range === r ? 'default' : 'outline'}
                  onClick={() => setRange(r)}
                >
                  Last {r.replace('d', ' Days')}
                </Button>
              ))}
            </div>
          }
        />

        {analyticsQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={5} />
        ) : analyticsQuery.error || !data ? (
          <ErrorState
            message={analyticsQuery.error ? extractApiErrorMessage(analyticsQuery.error) : undefined}
            onRetry={() => void analyticsQuery.refetch()}
          />
        ) : (
          <>
            <div className="grid gap-5 lg:grid-cols-12">
              <Card className="lg:col-span-8">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#2563EB]" />
                    Daily Platform Collected Revenue
                  </CardTitle>
                  <CardDescription>Real settled payments across all active tenants</CardDescription>
                </CardHeader>
                <CardContent>
                  {data.dailyRevenueSeries.length === 0 ? (
                    <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] text-xs text-[#64748B]">
                      No settled payments recorded in the selected window.
                    </div>
                  ) : (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data.dailyRevenueSeries}>
                          <defs>
                            <linearGradient id="saRev" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#F97316" stopOpacity={0.35} />
                              <stop offset="95%" stopColor="#F97316" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="revenue"
                            name="Settled Revenue"
                            stroke="#F97316"
                            fillOpacity={1}
                            fill="url(#saRev)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-4">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-[#10B981]" />
                    Payment Channels
                  </CardTitle>
                  <CardDescription>Volume by settled payment method</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.revenueByProvider.length === 0 ? (
                    <p className="text-xs text-[#64748B]">No payment transactions yet.</p>
                  ) : (
                    data.revenueByProvider.map((p) => (
                      <div
                        key={p.provider}
                        className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs"
                      >
                        <div>
                          <Badge variant={p.provider === 'CASH' ? 'green' : 'purple'}>
                            {p.provider}
                          </Badge>
                          <p className="mt-1 text-[#64748B]">{p.count} transactions</p>
                        </div>
                        <span className="text-sm font-extrabold text-[#111827]">
                          {p.totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))
                  )}

                  <div className="border-t border-[#E5E7EB] pt-3">
                    <p className="mb-2 text-xs font-semibold text-[#64748B]">Order Pipeline</p>
                    <div className="flex flex-wrap gap-1.5">
                      {data.orderStatusBreakdown.map((st) => (
                        <Badge key={st.status} variant="neutral">
                          {st.status}: {st.count}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#8B5CF6]" />
                  Top Performing Restaurants
                </CardTitle>
                <CardDescription>Ranked by non-cancelled order gross sales</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.topRestaurants.length === 0 ? (
                  <p className="text-xs text-[#64748B]">No orders recorded across tenants yet.</p>
                ) : (
                  data.topRestaurants.map((t, idx) => (
                    <div
                      key={t.restaurantId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 py-3 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFF4ED] font-extrabold text-[#EA580C]">
                          #{idx + 1}
                        </span>
                        <div>
                          <p className="font-bold text-[#111827]">{t.name}</p>
                          <p className="text-[11px] text-[#64748B]">/{t.slug}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant="purple">{t.plan}</Badge>
                        <span className="text-[#64748B]">{t.orderCount} orders</span>
                        <span className="text-sm font-extrabold text-[#111827]">
                          {t.grossSales.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
