'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, Clock, DollarSign, Download, ShoppingBag, Star } from 'lucide-react';
import * as React from 'react';
import {
  Bar,
  BarChart,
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
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { analyticsService } from '@/services/analytics.service';
import { AnalyticsRange } from '@/types/operations';

export default function OwnerAnalyticsPage() {
  const [range, setRange] = React.useState<AnalyticsRange>('7d');
  const [downloading, setDownloading] = React.useState(false);

  const overviewQuery = useQuery({
    queryKey: ['analytics-overview', range],
    queryFn: () => analyticsService.getOverview({ range }),
  });

  const handleDownloadCsv = async () => {
    try {
      setDownloading(true);
      const blob = await analyticsService.downloadCsvReport({ range });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `restaurant-analytics-${range}.csv`;
      anchor.click();
      window.URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const data = overviewQuery.data;
  const currency = data?.currency ?? 'USD';

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.ANALYTICS_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Analytics & Performance Reports"
          description="Live database aggregations separating settled revenue, gross order volume, prep speed, and top sellers."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {(['today', 'yesterday', '7d', '30d'] as const).map((r) => (
                <Button
                  key={r}
                  type="button"
                  size="sm"
                  variant={range === r ? 'default' : 'outline'}
                  onClick={() => setRange(r)}
                >
                  {r === '7d'
                    ? 'Last 7 Days'
                    : r === '30d'
                      ? 'Last 30 Days'
                      : r === 'today'
                        ? 'Today'
                        : 'Yesterday'}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={downloading}
                onClick={() => void handleDownloadCsv()}
              >
                <Download className="h-4 w-4" />
                {downloading ? 'Exporting...' : 'Export CSV'}
              </Button>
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
        ) : data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Collected Paid Revenue"
                value={`${currency} ${data.kpis.collectedPaidRevenue.toFixed(2)}`}
                subtitle={`Gross value: ${currency} ${data.kpis.grossOrderValue.toFixed(2)}`}
                icon={DollarSign}
                accent="green"
              />
              <StatCard
                title="Completed & Open Orders"
                value={String(data.kpis.totalOrders)}
                subtitle={`${data.kpis.cancelledOrders} cancelled`}
                icon={ShoppingBag}
                accent="blue"
              />
              <StatCard
                title="Avg Kitchen Prep Time"
                value={`${data.kpis.averagePrepMinutes} min`}
                subtitle="Order received to ready"
                icon={Clock}
                accent="orange"
              />
              <StatCard
                title="Average Guest Rating"
                value={data.kpis.totalReviews > 0 ? `${data.kpis.averageRating} / 5` : 'N/A'}
                subtitle={`${data.kpis.totalReviews} verified dining reviews`}
                icon={Star}
                accent="pink"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-[#2563EB]" />
                    Daily Revenue vs Unpaid Order Value
                  </CardTitle>
                  <CardDescription>
                    Paid payments collected vs total placed order value per day.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {data.dailySeries.length === 0 ? (
                    <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] text-xs text-[#64748B]">
                      No transactions recorded for this date range.
                    </div>
                  ) : (
                    <div className="h-[260px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data.dailySeries}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                          <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                          <Tooltip />
                          <Bar
                            dataKey="collectedRevenue"
                            name="Collected Paid Revenue"
                            fill="#10B981"
                            radius={[6, 6, 0, 0]}
                          />
                          <Bar
                            dataKey="grossOrderValue"
                            name="Gross Order Value"
                            fill="#2563EB"
                            radius={[6, 6, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Order Pipeline &amp; Top Dishes</CardTitle>
                  <CardDescription>Order breakdown &amp; top performers</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="default">
                      Received: {data.orderStatusBreakdown.RECEIVED}
                    </Badge>
                    <Badge variant="orange">
                      Preparing: {data.orderStatusBreakdown.PREPARING}
                    </Badge>
                    <Badge variant="purple">Ready: {data.orderStatusBreakdown.READY}</Badge>
                    <Badge variant="green">Served: {data.orderStatusBreakdown.SERVED}</Badge>
                    <Badge variant="red">
                      Cancelled: {data.orderStatusBreakdown.CANCELLED}
                    </Badge>
                  </div>

                  <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                    <p className="text-xs font-semibold text-[#64748B]">Top Selling Items</p>
                    {data.topItems.length === 0 ? (
                      <p className="text-xs text-[#64748B]">No dish sales data yet.</p>
                    ) : (
                      data.topItems.map((item, idx) => (
                        <div
                          key={item.menuItemId}
                          className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs"
                        >
                          <span className="font-semibold text-[#111827]">
                            {idx + 1}. {item.itemName}
                          </span>
                          <span className="text-[#64748B]">
                            {item.quantitySold} pcs ·{' '}
                            <strong className="text-[#111827]">
                              {currency} {item.grossSales.toFixed(2)}
                            </strong>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </ProtectedRoute>
  );
}
