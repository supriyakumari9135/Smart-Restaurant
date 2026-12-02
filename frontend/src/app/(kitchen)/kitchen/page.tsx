'use client';

import { CheckCircle2, Flame, RotateCcw, Sparkles } from 'lucide-react';
import * as React from 'react';
import { PageHeader } from '@/components/common/page-header';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OrderCard } from '@/features/kitchen/components/order-card';
import { KITCHEN_ORDERS_PREVIEW } from '@/features/kitchen/mock-data';
import { KitchenOrderPreview } from '@/types/domain';

interface KdsColumnMeta {
  status: KitchenOrderPreview['status'];
  title: string;
  subtitle: string;
  headerBg: string;
  headerText: string;
  countBg: string;
}

const KDS_COLUMNS: KdsColumnMeta[] = [
  {
    status: 'new',
    title: 'New Orders',
    subtitle: 'Incoming tickets awaiting line start',
    headerBg: 'bg-blue-50 border-blue-200',
    headerText: 'text-[#2563EB]',
    countBg: 'bg-[#2563EB] text-white',
  },
  {
    status: 'preparing',
    title: 'Preparing',
    subtitle: 'Active dishes on grill & sauté stations',
    headerBg: 'bg-orange-50 border-orange-200',
    headerText: 'text-[#F97316]',
    countBg: 'bg-[#F97316] text-white',
  },
  {
    status: 'ready',
    title: 'Ready to Serve',
    subtitle: 'Plated and waiting at expo pass',
    headerBg: 'bg-emerald-50 border-emerald-200',
    headerText: 'text-[#10B981]',
    countBg: 'bg-[#10B981] text-white',
  },
];

export default function KitchenDashboardPage() {
  const [orders, setOrders] = React.useState<KitchenOrderPreview[]>(KITCHEN_ORDERS_PREVIEW);

  const handleAdvanceStatus = (
    orderId: string,
    nextStatus: KitchenOrderPreview['status']
  ) => {
    setOrders((prev) =>
      prev.map((order) => (order.id === orderId ? { ...order, status: nextStatus } : order))
    );
  };

  const handleResetDemo = () => {
    setOrders(KITCHEN_ORDERS_PREVIEW);
  };

  const newOrders = orders.filter((o) => o.status === 'new');
  const preparingOrders = orders.filter((o) => o.status === 'preparing');
  const readyOrders = orders.filter((o) => o.status === 'ready');

  const columnMap: Record<KitchenOrderPreview['status'], KitchenOrderPreview[]> = {
    new: newOrders,
    preparing: preparingOrders,
    ready: readyOrders,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kitchen Display System"
        description="High-contrast ticket lanes optimized for kitchen tablets and expo monitors (Mock Preview)."
        badge={<Badge variant="orange">Live Queue Preview</Badge>}
        actions={
          <Button type="button" variant="outline" size="sm" onClick={handleResetDemo}>
            <RotateCcw className="h-4 w-4" />
            Reset Preview Queue
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="New Orders"
          value={String(newOrders.length)}
          subtitle="Awaiting acknowledgment"
          icon={Sparkles}
          accent="blue"
        />
        <StatCard
          title="Preparing"
          value={String(preparingOrders.length)}
          subtitle="Currently firing on line"
          icon={Flame}
          accent="orange"
        />
        <StatCard
          title="Ready for Pickup"
          value={String(readyOrders.length)}
          subtitle="On pass for runners"
          icon={CheckCircle2}
          accent="green"
        />
      </div>

      {/* 3-Column High-Contrast KDS Board */}
      <div className="grid gap-6 lg:grid-cols-3">
        {KDS_COLUMNS.map((column) => {
          const laneOrders = columnMap[column.status];
          return (
            <section
              key={column.status}
              className="flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"
            >
              <div
                className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-3 ${column.headerBg}`}
              >
                <div>
                  <h2 className={`text-base font-bold ${column.headerText}`}>{column.title}</h2>
                  <p className="text-xs text-[#64748B]">{column.subtitle}</p>
                </div>
                <span
                  className={`flex h-8 min-w-8 items-center justify-center rounded-full px-2.5 text-sm font-bold ${column.countBg}`}
                >
                  {laneOrders.length}
                </span>
              </div>

              <div className="space-y-4">
                {laneOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] px-4 py-10 text-center text-sm text-[#64748B]">
                    No tickets currently in {column.title}.
                  </div>
                ) : (
                  laneOrders.map((order) => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      onAdvanceStatus={handleAdvanceStatus}
                    />
                  ))
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
