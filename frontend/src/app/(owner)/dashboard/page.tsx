'use client';

import {
  ChefHat,
  DollarSign,
  QrCode,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import * as React from 'react';
import { DataTable, DataTableColumn } from '@/components/common/data-table';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { StatusBadge } from '@/components/common/status-badge';
import { ChartCard } from '@/components/dashboard/chart-card';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { APP_ROUTES } from '@/constants/routes';
import { ACCENT_STYLES } from '@/constants/theme';
import {
  POPULAR_DISHES_PREVIEW,
  RECENT_ORDERS_PREVIEW,
  RecentOrderPreview,
  WEEKLY_SALES_DATA,
} from '@/features/dashboard/mock-data';
import { cn, formatCurrency } from '@/lib/utils';

const ORDER_COLUMNS: DataTableColumn<RecentOrderPreview>[] = [
  {
    key: 'orderNumber',
    header: 'Order',
    render: (row) => <span className="font-bold text-[#111827]">{row.orderNumber}</span>,
  },
  {
    key: 'table',
    header: 'Table',
    render: (row) => <Badge variant="purple">{row.table}</Badge>,
  },
  {
    key: 'items',
    header: 'Items',
    render: (row) => (
      <div className="max-w-xs">
        <p className="truncate font-medium text-[#111827]">{row.itemsSummary}</p>
        <p className="text-xs text-[#64748B]">
          {row.itemCount} items • {row.timeAgo}
        </p>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <StatusBadge status={row.status} />,
  },
  {
    key: 'total',
    header: 'Amount',
    align: 'right',
    render: (row) => <span className="font-bold text-[#111827]">{formatCurrency(row.total)}</span>,
  },
];

export default function OwnerDashboardPage() {
  const [orderSearch, setOrderSearch] = React.useState('');

  const filteredOrders = React.useMemo(() => {
    const query = orderSearch.trim().toLowerCase();
    if (!query) return RECENT_ORDERS_PREVIEW;
    return RECENT_ORDERS_PREVIEW.filter(
      (order) =>
        order.orderNumber.toLowerCase().includes(query) ||
        order.table.toLowerCase().includes(query) ||
        order.itemsSummary.toLowerCase().includes(query)
    );
  }, [orderSearch]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Good evening, Aarav"
        description="Here is today's live operational snapshot for Saffron & Oak Kitchen (Mock Preview)."
        badge={<Badge variant="purple">Owner Dashboard Preview</Badge>}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href={APP_ROUTES.OWNER_TABLES}>
                <QrCode className="h-4 w-4 text-[#10B981]" />
                Manage Tables
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href={APP_ROUTES.KITCHEN}>
                <ChefHat className="h-4 w-4" />
                Open Kitchen KDS
              </Link>
            </Button>
          </>
        }
      />

      {/* KPI Metrics Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Today's Revenue"
          value="$4,980.00"
          change="+14.2%"
          trend="up"
          subtitle="vs last Saturday"
          icon={DollarSign}
          accent="blue"
        />
        <StatCard
          title="Total Orders"
          value="168"
          change="+18"
          trend="up"
          subtitle="6 active in kitchen"
          icon={ShoppingBag}
          accent="orange"
        />
        <StatCard
          title="Average Order Value"
          value="$29.64"
          change="+4.8%"
          trend="up"
          subtitle="Dine-in QR orders"
          icon={TrendingUp}
          accent="pink"
        />
        <StatCard
          title="Active Tables"
          value="9 / 12"
          change="75% Occupied"
          trend="neutral"
          subtitle="4 available now"
          icon={Users}
          accent="green"
        />
      </div>

      {/* Chart + Popular Dishes */}
      <div className="grid gap-6 lg:grid-cols-12">
        <ChartCard
          className="lg:col-span-7"
          title="Weekly Sales Overview"
          description="Daily dine-in & QR checkout revenue vs target benchmark"
          data={WEEKLY_SALES_DATA}
          action={<Badge variant="default">This Week</Badge>}
        />

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Popular Food Items</CardTitle>
            <CardDescription>Top performing dishes ordered today</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {POPULAR_DISHES_PREVIEW.map((dish, index) => {
              const accent = ACCENT_STYLES[dish.accent];
              return (
                <div
                  key={dish.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-2.5 transition-colors hover:bg-[#F8FAFC]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
                        accent.iconBg,
                        accent.iconText
                      )}
                    >
                      #{index + 1}
                    </span>
                    <Image
                      src={dish.image}
                      alt={dish.name}
                      width={48}
                      height={48}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#E5E7EB] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#111827]">{dish.name}</p>
                      <p className="text-xs text-[#64748B]">
                        {dish.category} • {dish.ordersToday} orders
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-[#111827]">
                    {formatCurrency(dish.revenue)}
                  </span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Recent Orders Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Recent Orders</CardTitle>
            <CardDescription>
              Live preview across New, Preparing, Ready, Served, and Cancelled statuses
            </CardDescription>
          </div>
          <SearchBar
            value={orderSearch}
            onChange={setOrderSearch}
            placeholder="Filter by order # or table..."
            className="w-full sm:w-64"
          />
        </CardHeader>
        <CardContent>
          <DataTable
            columns={ORDER_COLUMNS}
            data={filteredOrders}
            rowKey={(row) => row.id}
            emptyTitle="No matching orders"
            emptyDescription="Try clearing the order filter to view all preview tickets."
          />
        </CardContent>
      </Card>
    </div>
  );
}
