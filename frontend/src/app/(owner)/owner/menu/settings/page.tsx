'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Globe, Save, Utensils } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { OwnerLayout } from '@/components/layouts/owner-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import {
  BusyModeCard,
  PauseOrdersCard,
  RestaurantAvailabilityCard,
} from '@/features/menu/components/menu-settings-cards';
import { useMenuRealtimeSync } from '@/hooks/use-menu-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { menuService } from '@/services/menu.service';
import { AuthoritativeMenuAvailability } from '@/types/phase4';

function AdvancedMenuSettingsForm({
  state,
  canManage,
  onSaved,
}: {
  state: AuthoritativeMenuAvailability;
  canManage: boolean;
  onSaved: (message: string) => void;
}) {
  const [dineInEnabled, setDineInEnabled] = React.useState(state.dineInEnabled);
  const [menuPublished, setMenuPublished] = React.useState(state.menuPublished);
  const [defaultPrep, setDefaultPrep] = React.useState(String(state.defaultPreparationTime));
  const [customPrepAdj, setCustomPrepAdj] = React.useState(String(state.customPrepAdjustment));
  const [respectHours, setRespectHours] = React.useState(state.respectOperatingHours);
  const [showSoldOut, setShowSoldOut] = React.useState(state.showSoldOutItemsInPublicMenu);
  const [error, setError] = React.useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: () =>
      menuService.updateMenuSettings({
        dineInEnabled,
        menuPublished,
        defaultPreparationTime: Math.max(0, Number(defaultPrep) || 0),
        customPrepAdjustment: Number(customPrepAdj) || 0,
        respectOperatingHours: respectHours,
        showSoldOutItemsInPublicMenu: showSoldOut,
      }),
    onSuccess: () => {
      setError(null);
      onSaved('Menu availability and preparation settings updated.');
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Clock className="h-5 w-5 text-[#2563EB]" />
          Dine-In, Publishing & Preparation Controls
        </CardTitle>
        <CardDescription>
          Independent toggles for dine-in service, public menu visibility, operating hours sync, and prep buffers.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                  <Utensils className="h-4 w-4 text-[#10B981]" />
                  Dine-In Ordering
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Control table dine-in service independently of restaurant OPEN status.
                </p>
              </div>
              <input
                type="checkbox"
                checked={dineInEnabled}
                disabled={!canManage}
                onChange={(event) => setDineInEnabled(event.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
              <div>
                <p className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
                  <Globe className="h-4 w-4 text-[#8B5CF6]" />
                  Public Menu Published
                </p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Publish menu across QR scan endpoints and guest menu previews.
                </p>
              </div>
              <input
                type="checkbox"
                checked={menuPublished}
                disabled={!canManage}
                onChange={(event) => setMenuPublished(event.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
              <div>
                <p className="text-sm font-semibold text-[#111827]">Respect Operating Hours</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Automatically mark restaurant CLOSED outside configured daily intervals.
                </p>
              </div>
              <input
                type="checkbox"
                checked={respectHours}
                disabled={!canManage}
                onChange={(event) => setRespectHours(event.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
              <div>
                <p className="text-sm font-semibold text-[#111827]">Show Sold-Out Dishes</p>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Display out-of-stock dishes with a Sold Out badge on public menus.
                </p>
              </div>
              <input
                type="checkbox"
                checked={showSoldOut}
                disabled={!canManage}
                onChange={(event) => setShowSoldOut(event.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">
                Default Kitchen Preparation Time (minutes)
              </label>
              <Input
                type="number"
                min={0}
                max={240}
                disabled={!canManage}
                value={defaultPrep}
                onChange={(event) => setDefaultPrep(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">
                Custom Preparation Adjustment (+/- minutes)
              </label>
              <Input
                type="number"
                min={-30}
                max={120}
                disabled={!canManage}
                value={customPrepAdj}
                onChange={(event) => setCustomPrepAdj(event.target.value)}
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
              {error}
            </div>
          )}

          {canManage && (
            <div className="flex justify-end">
              <Button type="submit" disabled={saveMutation.isPending}>
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? 'Saving...' : 'Save Availability Settings'}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

export default function OwnerMenuSettingsPage() {
  useMenuRealtimeSync();
  const queryClient = useQueryClient();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.MENU_SETTINGS_MANAGE);

  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const settingsQuery = useQuery({
    queryKey: ['menu-settings'],
    queryFn: () => menuService.getMenuSettings(),
  });

  const refresh = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['menu-settings'] }),
      queryClient.invalidateQueries({ queryKey: ['menu-preview'] }),
    ]);
  }, [queryClient]);

  const statusMutation = useMutation({
    mutationFn: (next: 'OPEN' | 'CLOSED') => menuService.toggleRestaurantStatus(next),
    onSuccess: (updated) => {
      setFeedback({ type: 'success', text: `Restaurant marked ${updated.restaurantStatus}.` });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const pauseMutation = useMutation({
    mutationFn: ({ paused, reason }: { paused: boolean; reason?: string }) =>
      menuService.togglePauseOrders(paused, reason),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: updated.ordersPaused ? 'Incoming orders paused.' : 'Orders resumed.',
      });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  const busyMutation = useMutation({
    mutationFn: ({ busyMode, adj }: { busyMode: boolean; adj: number }) =>
      menuService.toggleBusyMode(busyMode, adj),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        text: updated.busyMode
          ? `Busy Mode enabled (~${updated.estimatedPreparationTime} min prep).`
          : 'Busy Mode turned off.',
      });
      void refresh();
    },
    onError: (err) => setFeedback({ type: 'error', text: extractApiErrorMessage(err) }),
  });

  if (settingsQuery.isLoading) {
    return (
      <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
        <OwnerLayout>
          <LoadingState label="Loading availability controls..." />
        </OwnerLayout>
      </ProtectedRoute>
    );
  }

  if (settingsQuery.isError || !settingsQuery.data) {
    return (
      <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
        <OwnerLayout>
          <ErrorState
            title="Unable to load menu settings"
            message={extractApiErrorMessage(settingsQuery.error)}
            onRetry={() => void settingsQuery.refetch()}
          />
        </OwnerLayout>
      </ProtectedRoute>
    );
  }

  const state = settingsQuery.data;

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.MENU_READ]}>
      <OwnerLayout>
        <div className="space-y-6">
          <PageHeader
            title="Menu & Kitchen Availability"
            description="Control live restaurant open state, order pausing, kitchen busy mode prep buffers, and public publishing."
            badge={
              <Badge variant={state.canAcceptOrders ? 'green' : 'red'}>
                {state.canAcceptOrders ? 'Ready for Orders' : 'Orders Halted'}
              </Badge>
            }
          />

          {feedback && (
            <div
              className={
                feedback.type === 'success'
                  ? 'flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-[#10B981]'
                  : 'flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-[#EF4444]'
              }
            >
              <span>{feedback.text}</span>
              <button type="button" onClick={() => setFeedback(null)} className="text-xs underline">
                Dismiss
              </button>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            <RestaurantAvailabilityCard
              state={state}
              canManage={canManage}
              pending={statusMutation.isPending}
              onToggleStatus={(next) => {
                if (
                  next === 'CLOSED' &&
                  !window.confirm('Close restaurant for customer menu ordering?')
                ) {
                  return;
                }
                statusMutation.mutate(next);
              }}
            />

            <PauseOrdersCard
              key={`pause-${state.ordersPaused}-${state.pauseReason ?? ''}`}
              state={state}
              canManage={canManage}
              pending={pauseMutation.isPending}
              onTogglePause={(paused, reason) => pauseMutation.mutate({ paused, reason })}
            />

            <BusyModeCard
              key={`busy-${state.busyMode}-${state.busyModePrepAdjustment}`}
              state={state}
              canManage={canManage}
              pending={busyMutation.isPending}
              onToggleBusyMode={(busyMode, adj) => busyMutation.mutate({ busyMode, adj })}
            />
          </div>

          <AdvancedMenuSettingsForm
            key={`${state.dineInEnabled}-${state.menuPublished}-${state.defaultPreparationTime}-${state.customPrepAdjustment}-${state.respectOperatingHours}-${state.showSoldOutItemsInPublicMenu}`}
            state={state}
            canManage={canManage}
            onSaved={(msg) => {
              setFeedback({ type: 'success', text: msg });
              void refresh();
            }}
          />
        </div>
      </OwnerLayout>
    </ProtectedRoute>
  );
}
