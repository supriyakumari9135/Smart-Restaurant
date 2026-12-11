'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  ConciergeBell,
  Flame,
  MessageSquare,
  Play,
  RefreshCw,
  ShoppingBag,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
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
import { useKitchenSocket } from '@/hooks/use-kitchen-socket';
import { useOrderNotificationSound } from '@/hooks/use-order-notification-sound';
import { extractApiErrorMessage } from '@/lib/api-client';
import { kitchenService } from '@/services/kitchen.service';
import { useOrderNotificationStore } from '@/stores/order-notification-store';
import { useUiStore } from '@/stores/ui-store';
import { KitchenPriority, StaffOrderRecord } from '@/types/operations';

function formatElapsed(createdAt: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(createdAt).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export default function KitchenDashboardPage() {
  const queryClient = useQueryClient();
  const { enabled: soundEnabled, testSound } = useOrderNotificationSound();
  const setSoundEnabled = useOrderNotificationStore((s) => s.setEnabled);
  const highlightedOrderIds = useOrderNotificationStore((s) => s.highlightedOrderIds);
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [delayTarget, setDelayTarget] = React.useState<StaffOrderRecord | null>(null);
  const [delayMinutes, setDelayMinutes] = React.useState('10');
  const [delayReason, setDelayReason] = React.useState('');
  const [notesTarget, setNotesTarget] = React.useState<StaffOrderRecord | null>(null);
  const [notesValue, setNotesValue] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const { connected } = useKitchenSocket();

  const queueQuery = useQuery({
    queryKey: ['kitchen-queue'],
    queryFn: () => kitchenService.getQueue(),
    refetchInterval: connected ? 15000 : 5000,
  });

  const invalidate = async () => {
    setActionError(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['kitchen-queue'] }),
      queryClient.invalidateQueries({ queryKey: ['owner-orders'] }),
    ]);
  };

  const acceptMutation = useMutation({
    mutationFn: (id: string) => kitchenService.acceptOrder(id),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => kitchenService.startPreparation(id),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const readyMutation = useMutation({
    mutationFn: (id: string) => kitchenService.markReady(id),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const priorityMutation = useMutation({
    mutationFn: ({ id, priority }: { id: string; priority: KitchenPriority }) =>
      kitchenService.setPriority(id, priority),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const delayMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      isDelayed: boolean;
      delayMinutes?: number;
      delayReason?: string;
    }) =>
      kitchenService.markDelayed(payload.id, {
        isDelayed: payload.isDelayed,
        delayMinutes: payload.delayMinutes,
        delayReason: payload.delayReason,
      }),
    onSuccess: async () => {
      setDelayTarget(null);
      setDelayReason('');
      await invalidate();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const notesMutation = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      kitchenService.updateNotes(id, notes),
    onSuccess: async () => {
      setNotesTarget(null);
      await invalidate();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const counts = queueQuery.data?.counts ?? {
    NEW: 0,
    PREPARING: 0,
    READY: 0,
    delayed: 0,
    urgent: 0,
  };

  const activeTotal = counts.NEW + counts.PREPARING + counts.READY;
  const setKitchenActiveCount = useUiStore((s) => s.setKitchenActiveCount);

  React.useEffect(() => {
    setKitchenActiveCount(activeTotal);
  }, [activeTotal, setKitchenActiveCount]);

  const renderTicketCard = (order: StaffOrderRecord, column: 'NEW' | 'PREPARING' | 'READY') => {
    const isUrgent = order.kitchen.priority === 'URGENT';
    const isHigh = order.kitchen.priority === 'HIGH';
    const isNewlyArrived = column === 'NEW' && (highlightedOrderIds[order.id] ?? 0) > nowMs;
    const nextPriority: KitchenPriority =
      order.kitchen.priority === 'NORMAL'
        ? 'HIGH'
        : order.kitchen.priority === 'HIGH'
          ? 'URGENT'
          : 'NORMAL';

    return (
      <div
        key={order.id}
        className={`rounded-2xl border bg-white p-4 shadow-xs transition-all duration-300 hover:shadow-md ${
          isNewlyArrived
            ? 'border-[#F97316] ring-2 ring-[#F97316]/35'
            : 'border-[#E5E7EB]'
        } ${
          isUrgent ? 'border-l-4 border-l-[#EF4444]' : isHigh ? 'border-l-4 border-l-[#F97316]' : ''
        }`}
      >
        <div className="space-y-3">
          {/* Ticket Header */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-50 text-[#7C3AED]">
                  <UtensilsCrossed className="h-4 w-4" />
                </span>
                <span className="text-base font-extrabold text-[#111827]">
                  Table {order.tableNumber}
                </span>
                <span className="rounded-full border border-[#E5E7EB] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                  {order.orderNumber}
                </span>
                {isNewlyArrived && (
                  <span className="animate-pulse rounded-full bg-[#F97316] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                    New
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-[#64748B]">
                {order.customerName ? `Guest: ${order.customerName}` : 'Dine-In QR Order'}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1">
              <div className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-[#E11D48]">
                <Clock className="h-3 w-3" />
                {formatElapsed(order.createdAt, nowMs)}
              </div>
              <div className="flex flex-wrap gap-1">
                {order.kitchen.priority !== 'NORMAL' && (
                  <Badge variant={isUrgent ? 'red' : 'orange'}>
                    <Flame className="h-3 w-3" />
                    {order.kitchen.priority}
                  </Badge>
                )}
                {order.kitchen.isDelayed && (
                  <Badge variant="yellow">
                    +{order.kitchen.delayMinutes ?? 10}m Delayed
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Item List */}
          <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1">
            {order.items.map((item, idx) => (
              <div key={`${order.id}-${item.menuItemId}-${idx}`} className="py-2 text-xs">
                <div className="flex items-center gap-2 font-bold text-[#111827]">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-blue-50 px-1 text-[11px] font-extrabold text-[#2563EB]">
                    {item.quantity}x
                  </span>
                  <span>
                    {item.itemName}
                    {item.selectedVariant ? ` – ${item.selectedVariant.name}` : ''}
                  </span>
                </div>
                {item.selectedVariant && (
                  <div className="mt-1 flex flex-wrap gap-1.5 pl-7">
                    {item.selectedVariant.size && (
                      <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-[#9A3412]">
                        Size: {item.selectedVariant.size}
                      </span>
                    )}
                    {item.selectedVariant.flavour && (
                      <span className="rounded-md bg-purple-100 px-2 py-0.5 text-[11px] font-bold text-[#6B21A8]">
                        Flavour: {item.selectedVariant.flavour}
                      </span>
                    )}
                    {item.selectedVariant.portion && (
                      <span className="rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-[#1E40AF]">
                        Portion: {item.selectedVariant.portion}
                      </span>
                    )}
                  </div>
                )}
                {item.selectedAddons.length > 0 && (
                  <p className="mt-0.5 pl-7 text-[11px] text-[#64748B]">
                    + {item.selectedAddons.map((a) => a.optionName).join(', ')}
                  </p>
                )}
                {item.specialInstructions && (
                  <p className="mt-0.5 pl-7 text-[11px] font-medium text-[#EA580C]">
                    Note: {item.specialInstructions}
                  </p>
                )}
              </div>
            ))}
          </div>

          {order.specialInstructions && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950">
              <strong className="font-bold">Order Note:</strong> {order.specialInstructions}
            </div>
          )}

          {order.kitchen.internalNotes && (
            <div className="rounded-xl border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
              <strong className="font-bold">Chef Note:</strong> {order.kitchen.internalNotes}
            </div>
          )}

          {/* Action Chips */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() =>
                priorityMutation.mutate({ id: order.id, priority: nextPriority })
              }
              disabled={priorityMutation.isPending}
              title="Cycle Priority"
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-[11px] font-bold text-[#E11D48] hover:bg-rose-100 disabled:opacity-50"
            >
              <Flame className="h-3 w-3" />
              {nextPriority === 'NORMAL' ? 'Normal' : nextPriority === 'URGENT' ? 'Urgent' : 'High'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDelayTarget(order);
                setDelayMinutes(String(order.kitchen.delayMinutes ?? 10));
                setDelayReason(order.kitchen.delayReason ?? '');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
            >
              <AlertTriangle className="h-3 w-3" />
              Delay
            </button>
            <button
              type="button"
              onClick={() => {
                setNotesTarget(order);
                setNotesValue(order.kitchen.internalNotes ?? '');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
            >
              <MessageSquare className="h-3 w-3" />
              Note
            </button>
          </div>

          {/* Primary Ticket Actions */}
          {column === 'NEW' && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {!order.kitchen.acceptedAt ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => acceptMutation.mutate(order.id)}
                  disabled={acceptMutation.isPending}
                  className="w-full rounded-xl font-bold"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept
                </Button>
              ) : (
                <div className="flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700">
                  <Check className="mr-1 h-3.5 w-3.5" />
                  Accepted
                </div>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => startMutation.mutate(order.id)}
                disabled={startMutation.isPending}
                className="w-full rounded-xl bg-[#2563EB] font-bold text-white hover:bg-[#1D4ED8]"
              >
                <Play className="h-3.5 w-3.5" />
                Start Preparing
              </Button>
            </div>
          )}

          {column === 'PREPARING' && (
            <Button
              type="button"
              size="sm"
              onClick={() => readyMutation.mutate(order.id)}
              disabled={readyMutation.isPending}
              className="w-full rounded-xl bg-[#10B981] font-bold text-white hover:bg-[#059669]"
            >
              <CheckCircle2 className="h-4 w-4" />
              Mark Ready for Pickup
            </Button>
          )}

          {column === 'READY' && (
            <div className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Ready for Waiter Pickup
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.KITCHEN_READ]}>
      <>
        <div className="space-y-5">
          {/* Top Gradient Kitchen Orders Banner */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#4F46E5] via-[#7C3AED] to-[#D946EF] px-5 py-4 text-white shadow-md sm:px-6">
            <ChefHat
              className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 -translate-x-1/2 -translate-y-1/2 text-white/15"
              strokeWidth={1.3}
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
                  <ChefHat className="h-6 w-6 text-white" />
                </span>
                <div>
                  <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                    Kitchen Orders
                  </h1>
                  <p className="text-xs font-medium text-white/90 sm:text-sm">
                    Manage, prepare and dispatch food orders in real-time.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#111827] shadow-xs">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      connected ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                    }`}
                  />
                  <span>{connected ? 'Realtime Live' : 'Polling Active'}</span>
                  <span className="text-[#CBD5E1]">|</span>
                  <button
                    type="button"
                    onClick={() => void queueQuery.refetch()}
                    disabled={queueQuery.isFetching}
                    className="inline-flex items-center gap-1 text-[#475569] hover:text-[#111827]"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${queueQuery.isFetching ? 'animate-spin' : ''}`}
                    />
                    <span>{queueQuery.isFetching ? 'Syncing...' : 'Sync Now'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/30"
                >
                  {soundEnabled ? (
                    <>
                      <Volume2 className="h-3.5 w-3.5" />
                      <span>Sound On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      <span>Muted</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void testSound()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs hover:bg-white/30"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span>Test Sound</span>
                </button>
              </div>
            </div>
          </div>

          {/* 4 Pastel KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <div className="flex items-center gap-3.5 rounded-2xl border border-blue-100 bg-gradient-to-br from-[#EFF6FF] to-white p-4 shadow-2xs">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-[#2563EB]">
                <ShoppingBag className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#64748B]">New Orders</p>
                <p className="text-2xl font-black text-[#111827]">{counts.NEW}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-2xl border border-orange-100 bg-gradient-to-br from-[#FFF7ED] to-white p-4 shadow-2xs">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-[#EA580C]">
                <ChefHat className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#64748B]">Preparing</p>
                <p className="text-2xl font-black text-[#111827]">{counts.PREPARING}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-100 bg-gradient-to-br from-[#ECFDF5] to-white p-4 shadow-2xs">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#059669]">
                <ConciergeBell className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#64748B]">Ready for Pickup</p>
                <p className="text-2xl font-black text-[#111827]">{counts.READY}</p>
              </div>
            </div>

            <div className="flex items-center gap-3.5 rounded-2xl border border-purple-100 bg-gradient-to-br from-[#F5F3FF] to-white p-4 shadow-2xs">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-[#7C3AED]">
                <Flame className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-semibold text-[#64748B]">Urgent / Delayed</p>
                <p className="text-2xl font-black text-[#111827]">
                  {counts.urgent + counts.delayed}
                </p>
              </div>
            </div>
          </div>

          {actionError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
              {actionError}
            </div>
          )}

          {queueQuery.isLoading ? (
            <LoadingState variant="skeleton" rows={6} />
          ) : queueQuery.error ? (
            <ErrorState
              message={extractApiErrorMessage(queueQuery.error)}
              onRetry={() => void queueQuery.refetch()}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-3 lg:items-start">
              {/* Column 1: NEW */}
              <Card className="overflow-hidden rounded-2xl border-[#E5E7EB] bg-white shadow-xs">
                <div className="flex items-center justify-between bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 py-3 text-white">
                  <div className="flex items-center gap-2 text-sm font-extrabold">
                    <Bell className="h-4 w-4" />
                    <span>New Incoming Orders ({counts.NEW})</span>
                  </div>
                </div>
                <CardContent className="space-y-3 p-4">
                  {(queueQuery.data?.columns.NEW ?? []).length === 0 ? (
                    <div className="flex flex-col items-center py-12 text-center">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-[#2563EB]">
                        <Bell className="h-7 w-7" />
                      </span>
                      <p className="mt-3 text-sm font-bold text-[#111827]">
                        No incoming orders
                      </p>
                      <p className="mt-1 max-w-[220px] text-xs text-[#64748B]">
                        New table QR orders will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    queueQuery.data!.columns.NEW.map((order) => renderTicketCard(order, 'NEW'))
                  )}
                </CardContent>
              </Card>

              {/* Column 2: PREPARING */}
              <Card className="overflow-hidden rounded-2xl border-[#E5E7EB] bg-white shadow-xs">
                <div className="flex items-center justify-between bg-gradient-to-r from-[#F97316] to-[#EA580C] px-4 py-3 text-white">
                  <div className="flex items-center gap-2 text-sm font-extrabold">
                    <ChefHat className="h-4 w-4" />
                    <span>Preparing Now ({counts.PREPARING})</span>
                  </div>
                </div>
                <CardContent className="space-y-3 p-4">
                  {(queueQuery.data?.columns.PREPARING ?? []).length === 0 ? (
                    <div className="flex flex-col items-center py-12 text-center">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-50 text-[#F97316]">
                        <ChefHat className="h-7 w-7" />
                      </span>
                      <p className="mt-3 text-sm font-bold text-[#111827]">
                        No orders are being prepared
                      </p>
                      <p className="mt-1 max-w-[230px] text-xs text-[#64748B]">
                        Accepted orders will appear here once you start preparing them.
                      </p>
                    </div>
                  ) : (
                    queueQuery.data!.columns.PREPARING.map((order) =>
                      renderTicketCard(order, 'PREPARING')
                    )
                  )}
                </CardContent>
              </Card>

              {/* Column 3: READY */}
              <Card className="overflow-hidden rounded-2xl border-[#E5E7EB] bg-white shadow-xs">
                <div className="flex items-center justify-between bg-gradient-to-r from-[#10B981] to-[#059669] px-4 py-3 text-white">
                  <div className="flex items-center gap-2 text-sm font-extrabold">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Ready for Pickup ({counts.READY})</span>
                  </div>
                </div>
                <CardContent className="space-y-3 p-4">
                  {(queueQuery.data?.columns.READY ?? []).length === 0 ? (
                    <div className="flex flex-col items-center py-12 text-center">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-[#10B981]">
                        <ConciergeBell className="h-7 w-7" />
                      </span>
                      <p className="mt-3 text-sm font-bold text-[#111827]">
                        No orders ready for pickup
                      </p>
                      <p className="mt-1 max-w-[230px] text-xs text-[#64748B]">
                        Completed orders will appear here for pickup or serving.
                      </p>
                    </div>
                  ) : (
                    queueQuery.data!.columns.READY.map((order) =>
                      renderTicketCard(order, 'READY')
                    )
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>

        {/* Delay Modal */}
        <Dialog open={Boolean(delayTarget)} onOpenChange={(open) => !open && setDelayTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Report Kitchen Delay — {delayTarget?.orderNumber}</DialogTitle>
              <DialogDescription>
                Notify floor staff about additional preparation time for Table{' '}
                {delayTarget?.tableNumber}.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#111827]">
                  Estimated Delay (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#111827]">Reason (optional)</label>
                <input
                  type="text"
                  value={delayReason}
                  onChange={(e) => setDelayReason(e.target.value)}
                  placeholder="e.g., Wood-fired oven resting, extra crisp request"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                {delayTarget?.kitchen.isDelayed && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      delayMutation.mutate({ id: delayTarget.id, isDelayed: false })
                    }
                  >
                    Clear Delay Flag
                  </Button>
                )}
                <Button
                  type="button"
                  variant="orange"
                  disabled={delayMutation.isPending}
                  onClick={() =>
                    delayTarget &&
                    delayMutation.mutate({
                      id: delayTarget.id,
                      isDelayed: true,
                      delayMinutes: Number(delayMinutes) || 10,
                      delayReason: delayReason || undefined,
                    })
                  }
                >
                  Save Delay Alert
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Internal Notes Modal */}
        <Dialog open={Boolean(notesTarget)} onOpenChange={(open) => !open && setNotesTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Kitchen Internal Note — {notesTarget?.orderNumber}</DialogTitle>
              <DialogDescription>
                Add prep station notes visible only to kitchen and service staff.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <textarea
                rows={3}
                value={notesValue}
                onChange={(e) => setNotesValue(e.target.value)}
                placeholder="e.g., Allergy check confirmed, serve sauce on the side"
                className="w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setNotesTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={notesMutation.isPending}
                  onClick={() =>
                    notesTarget &&
                    notesMutation.mutate({ id: notesTarget.id, notes: notesValue })
                  }
                >
                  Save Note
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </>
    </ProtectedRoute>
  );
}
