'use client';

import { Bell, CheckCircle2, Volume2, VolumeX } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useOrderNotificationSound } from '@/hooks/use-order-notification-sound';
import { useOrderNotificationStore } from '@/stores/order-notification-store';

export function OrderSoundSettingsCard() {
  const { enabled, volume, audioActivated, autoplayBlocked, testSound } =
    useOrderNotificationSound();
  const savePreferences = useOrderNotificationStore((s) => s.savePreferences);

  const [draftOverrides, setDraftOverrides] = React.useState<{
    enabled?: boolean;
    volume?: number;
  }>({});
  const [savedFeedback, setSavedFeedback] = React.useState<string | null>(null);
  const [testError, setTestError] = React.useState<string | null>(null);
  const [testing, setTesting] = React.useState(false);

  const draftEnabled = draftOverrides.enabled ?? enabled;
  const draftVolume = draftOverrides.volume ?? volume;

  const handleSave = () => {
    savePreferences({ enabled: draftEnabled, volume: draftVolume });
    setDraftOverrides({});
    setTestError(null);
    setSavedFeedback('Notification sound preferences saved for this device.');
    window.setTimeout(() => setSavedFeedback(null), 3500);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestError(null);
    try {
      const ok = await testSound(draftVolume);
      if (!ok) {
        setTestError('Browser blocked playback or volume is 0%. Click again to allow audio.');
      }
    } finally {
      setTesting(false);
    }
  };

  const statusBadge = !draftEnabled ? (
    <Badge variant="neutral">
      <VolumeX className="h-3 w-3" />
      Muted
    </Badge>
  ) : autoplayBlocked ? (
    <Badge variant="yellow">Activation Needed</Badge>
  ) : audioActivated ? (
    <Badge variant="green">
      <Volume2 className="h-3 w-3" />
      Active · {draftVolume}%
    </Badge>
  ) : (
    <Badge variant="orange">Ready · {draftVolume}%</Badge>
  );

  return (
    <Card id="order-sound-settings">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[#F97316]" />
              Real-Time Order Sound Alerts
            </CardTitle>
            <CardDescription>
              Configure the pleasant new-order chime for this device across Owner, Manager, KDS, and
              Waiter dashboards.
            </CardDescription>
          </div>
          {statusBadge}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-sm font-semibold text-[#111827]">
          <div>
            <p>Enable New Order Notification Sound</p>
            <p className="text-xs font-normal text-[#64748B]">
              Plays a short chime only when a genuinely new customer order arrives.
            </p>
          </div>
          <input
            type="checkbox"
            checked={draftEnabled}
            onChange={(e) =>
              setDraftOverrides((prev) => ({ ...prev, enabled: e.target.checked }))
            }
            className="h-4 w-4 accent-[#F97316]"
          />
        </label>

        <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#111827]">
            <span>Notification Volume</span>
            <span className="rounded-md bg-orange-50 px-2 py-0.5 font-bold text-[#EA580C]">
              {draftVolume}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={!draftEnabled}
            value={draftVolume}
            onChange={(e) =>
              setDraftOverrides((prev) => ({ ...prev, volume: Number(e.target.value) }))
            }
            aria-label="Order notification volume"
            className="h-2 w-full cursor-pointer accent-[#F97316] disabled:cursor-not-allowed disabled:opacity-50"
          />
          <div className="flex justify-between text-[11px] text-[#64748B]">
            <span>0% (Silent)</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>

        {savedFeedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
            <span>{savedFeedback}</span>
          </div>
        )}

        {testError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800">
            {testError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={testing || draftVolume === 0}
            onClick={() => void handleTest()}
          >
            <Volume2 className="h-4 w-4 text-[#F97316]" />
            {testing ? 'Playing...' : 'Test Sound'}
          </Button>
          <Button type="button" variant="orange" onClick={handleSave}>
            Save Sound Preferences
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
