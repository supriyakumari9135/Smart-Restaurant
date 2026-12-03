'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  MessageSquare,
  Play,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { useKitchenSocket } from '@/hooks/use-kitchen-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { kitchenService } from '@/services/kitchen.service';
import { useUiStore } from '@/stores/ui-store';
import { KitchenPriority, StaffOrderRecord } from '@/types/operations';

function playKdsBeep() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 780;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore audio restriction if browser has not received user gesture
  }
}

function formatElapsed(createdAt: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(createdAt).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export default function KitchenDashboardPage() {
  const queryClient = useQueryClient();
  const [soundEnabled, setSoundEnabled] = React.useState(true);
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

  const { connected } = useKitchenSocket(() => {
    if (soundEnabled) {
      playKdsBeep();
    }
  });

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
    const nextPriority: KitchenPriority =
      order.kitchen.priority === 'NORMAL'
        ? 'HIGH'
        : order.kitchen.priority === 'HIGH'
          ? 'URGENT'
          : 'NORMAL';

    return (
      <Card
        key={order.id}
        className={`border-[#E5E7EB] bg-white shadow-xs transition-shadow hover:shadow-md ${
          isUrgent ? 'border-l-4 border-l-[#EF4444]' : isHigh ? 'border-l-4 border-l-[#F97316]' : ''
        }`}
      >
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold text-[#111827]">
                  Table {order.tableNumber}
                </span>
                <Badge variant="neutral">{order.orderNumber}</Badge>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {order.customerName ? `Guest: ${order.customerName}` : 'Dine-In QR Order'}
              </p>
            </div>

            <div className="flex flex-col items-end gap-1">
              <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-[#111827]">
                <Clock className="h-3 w-3 text-[#2563EB]" />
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

          <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5">
            {order.items.map((item, idx) => (
              <div key={`${order.id}-${item.menuItemId}-${idx}`} className="py-2 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold text-[#111827]">
                  <span>
                    <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-white text-[11px] font-bold text-[#2563EB] shadow-2xs">
                      {item.quantity}x
                    </span>
                    {item.itemName}
                  </span>
                </div>
                {item.selectedAddons.length > 0 && (
                  <p className="mt-1 pl-6 text-[11px] text-[#64748B]">
                    + {item.selectedAddons.map((a) => a.optionName).join(', ')}
                  </p>
                )}
                {item.specialInstructions && (
                  <p className="mt-1 pl-6 text-[11px] font-medium text-[#F97316]">
                    Note: {item.specialInstructions}
                  </p>
                )}
              </div>
            ))}
          </div>

          {order.specialInstructions && (
            <div className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-900">
              <strong>Order Note:</strong> {order.specialInstructions}
            </div>
          )}

          {order.kitchen.internalNotes && (
            <div className="rounded-lg border border-purple-200 bg-purple-50 px-3 py-2 text-xs text-purple-900">
              <strong>Chef Note:</strong> {order.kitchen.internalNotes}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  priorityMutation.mutate({ id: order.id, priority: nextPriority })
                }
                disabled={priorityMutation.isPending}
                title="Cycle Priority"
              >
                <Flame className="h-3.5 w-3.5 text-[#F97316]" />
                {nextPriority}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDelayTarget(order);
                  setDelayMinutes(String(order.kitchen.delayMinutes ?? 10));
                  setDelayReason(order.kitchen.delayReason ?? '');
                }}
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                Delay
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setNotesTarget(order);
                  setNotesValue(order.kitchen.internalNotes ?? '');
                }}
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#8B5CF6]" />
                Note
              </Button>
            </div>

            {column === 'NEW' && (
              <div className="flex gap-1.5">
                {!order.kitchen.acceptedAt && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => acceptMutation.mutate(order.id)}
                    disabled={acceptMutation.isPending}
                  >
                    Accept
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="orange"
                  onClick={() => startMutation.mutate(order.id)}
                  disabled={startMutation.isPending}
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
                variant="default"
                onClick={() => readyMutation.mutate(order.id)}
                disabled={readyMutation.isPending}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Mark Ready
              </Button>
            )}

            {column === 'READY' && (
              <Badge variant="green" className="px-3 py-1">
                Ready for Waiter Pickup
              </Badge>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.KITCHEN_READ]}>
      <>
        <div className="space-y-5">
          {/* KDS Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={connected ? 'green' : 'yellow'}>
                {connected ? 'Realtime Socket Live' : 'Polling Fallback Active'}
              </Badge>
              <Badge variant="default">{counts.NEW} New</Badge>
              <Badge variant="orange">{counts.PREPARING} Preparing</Badge>
              <Badge variant="green">{counts.READY} Ready</Badge>
              {counts.delayed > 0 && <Badge variant="red">{counts.delayed} Delayed</Badge>}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSoundEnabled((v) => !v)}
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4 text-[#10B981]" />
                    Sound On
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4 text-[#64748B]" />
                    Muted
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void queueQuery.refetch()}
                disabled={queueQuery.isFetching}
              >
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>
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
            <div className="grid gap-5 lg:grid-cols-3">
              {/* Column 1: NEW */}
              <Card className="border-[#E5E7EB] bg-white">
                <CardHeader className="border-b border-[#E5E7EB] bg-blue-50/60 pb-3">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2 text-[#1E3A8A]">
                      <Bell className="h-4 w-4 text-[#2563EB]" />
                      New Incoming Orders
                    </span>
                    <Badge variant="default">{counts.NEW}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-4">
                  {(queueQuery.data?.columns.NEW ?? []).length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#64748B]">
                      No incoming tickets waiting.
                    </p>
                  ) : (
                    queueQuery.data!.columns.NEW.map((order) => renderTicketCard(order, 'NEW'))
                  )}
                </CardContent>
              </Card>

              {/* Column 2: PREPARING */}
              <Card className="border-[#E5E7EB] bg-white">
                <CardHeader className="border-b border-[#E5E7EB] bg-orange-50/70 pb-3">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2 text-[#9A3412]">
                      <ChefHat className="h-4 w-4 text-[#F97316]" />
                      Preparing Now
                    </span>
                    <Badge variant="orange">{counts.PREPARING}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-4">
                  {(queueQuery.data?.columns.PREPARING ?? []).length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#64748B]">
                      Nothing actively on the line.
                    </p>
                  ) : (
                    queueQuery.data!.columns.PREPARING.map((order) =>
                      renderTicketCard(order, 'PREPARING')
                    )
                  )}
                </CardContent>
              </Card>

              {/* Column 3: READY */}
              <Card className="border-[#E5E7EB] bg-white">
                <CardHeader className="border-b border-[#E5E7EB] bg-emerald-50/70 pb-3">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2 text-[#065F46]">
                      <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                      Ready for Pickup
                    </span>
                    <Badge variant="green">{counts.READY}</Badge>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 p-4">
                  {(queueQuery.data?.columns.READY ?? []).length === 0 ? (
                    <p className="py-8 text-center text-xs text-[#64748B]">
                      No orders waiting at pass.
                    </p>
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
