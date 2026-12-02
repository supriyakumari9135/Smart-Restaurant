'use client';

import { Flame, PauseCircle, PlayCircle, Power, Store } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AuthoritativeMenuAvailability } from '@/types/phase4';

export function RestaurantAvailabilityCard({
  state,
  canManage,
  pending,
  onToggleStatus,
}: {
  state: AuthoritativeMenuAvailability;
  canManage: boolean;
  pending?: boolean;
  onToggleStatus: (nextStatus: 'OPEN' | 'CLOSED') => void;
}) {
  const isOpen = state.restaurantStatus === 'OPEN';

  return (
    <Card className="overflow-hidden border-[#E5E7EB]">
      <div className={`h-1.5 w-full ${isOpen ? 'bg-[#10B981]' : 'bg-[#EF4444]'}`} />
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Store className="h-4 w-4 text-[#2563EB]" />
              Restaurant Availability
            </CardTitle>
            <CardDescription className="text-xs">
              Authoritative ordering status combining manual switch and operating hours ({state.timezone}).
            </CardDescription>
          </div>
          <Badge variant={isOpen ? 'green' : 'red'}>{state.restaurantStatus}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
          <p>
            Manual setting: <strong className="text-[#111827]">{state.manualStatus}</strong> ·
            Operating hours:{' '}
            <strong className="text-[#111827]">
              {state.withinOperatingHours ? 'Currently Open Window' : 'Outside Hours'}
            </strong>
          </p>
        </div>

        {canManage && (
          <Button
            className="w-full"
            variant={state.manualStatus === 'OPEN' ? 'destructive' : 'emerald'}
            disabled={pending}
            onClick={() => onToggleStatus(state.manualStatus === 'OPEN' ? 'CLOSED' : 'OPEN')}
          >
            <Power className="h-4 w-4" />
            {state.manualStatus === 'OPEN' ? 'Close Restaurant Now' : 'Open Restaurant Now'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export function PauseOrdersCard({
  state,
  canManage,
  pending,
  onTogglePause,
}: {
  state: AuthoritativeMenuAvailability;
  canManage: boolean;
  pending?: boolean;
  onTogglePause: (paused: boolean, reason?: string) => void;
}) {
  const [reason, setReason] = React.useState(state.pauseReason ?? '');

  return (
    <Card className="overflow-hidden border-[#E5E7EB]">
      <div
        className={`h-1.5 w-full ${state.ordersPaused ? 'bg-[#FACC15]' : 'bg-[#2563EB]'}`}
      />
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <PauseCircle className="h-4 w-4 text-[#F97316]" />
              Pause Incoming Orders
            </CardTitle>
            <CardDescription className="text-xs">
              Temporarily halt customer order placement while keeping the restaurant open.
            </CardDescription>
          </div>
          <Badge variant={state.ordersPaused ? 'yellow' : 'green'}>
            {state.ordersPaused ? 'Orders Paused' : 'Accepting Orders'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {canManage && (
          <>
            <Input
              placeholder="Optional pause note shown to diners (e.g. Rush hour break)"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <Button
              className="w-full"
              variant={state.ordersPaused ? 'emerald' : 'orange'}
              disabled={pending}
              onClick={() => onTogglePause(!state.ordersPaused, reason.trim() || undefined)}
            >
              {state.ordersPaused ? (
                <>
                  <PlayCircle className="h-4 w-4" />
                  Resume Orders
                </>
              ) : (
                <>
                  <PauseCircle className="h-4 w-4" />
                  Pause Orders
                </>
              )}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function BusyModeCard({
  state,
  canManage,
  pending,
  onToggleBusyMode,
}: {
  state: AuthoritativeMenuAvailability;
  canManage: boolean;
  pending?: boolean;
  onToggleBusyMode: (busyMode: boolean, adjustmentMinutes: number) => void;
}) {
  const [adjustment, setAdjustment] = React.useState(String(state.busyModePrepAdjustment));

  return (
    <Card className="overflow-hidden border-[#E5E7EB]">
      <div className={`h-1.5 w-full ${state.busyMode ? 'bg-[#F97316]' : 'bg-[#8B5CF6]'}`} />
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flame className="h-4 w-4 text-[#EC4899]" />
              Kitchen Busy Mode
            </CardTitle>
            <CardDescription className="text-xs">
              Automatically adds extra preparation time without closing your dining room.
            </CardDescription>
          </div>
          <Badge variant={state.busyMode ? 'orange' : 'neutral'}>
            {state.busyMode ? 'Busy Mode ON' : 'Normal Pace'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs">
          <span className="text-[#64748B]">Estimated total prep time</span>
          <span className="font-bold text-[#111827]">{state.estimatedPreparationTime} min</span>
        </div>

        {canManage && (
          <>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">
                Busy Mode Extra Prep Buffer (minutes)
              </label>
              <Input
                type="number"
                min={0}
                max={120}
                value={adjustment}
                onChange={(event) => setAdjustment(event.target.value)}
              />
            </div>

            <Button
              className="w-full"
              variant={state.busyMode ? 'outline' : 'purple'}
              disabled={pending}
              onClick={() =>
                onToggleBusyMode(!state.busyMode, Math.max(0, Number(adjustment) || 0))
              }
            >
              <Flame className="h-4 w-4" />
              {state.busyMode ? 'Disable Busy Mode' : 'Activate Busy Mode'}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
