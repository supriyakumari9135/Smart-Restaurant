'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Save, Wifi } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { operationsService } from '@/services/operations.service';
import { WifiSettingsData } from '@/types/operations';

function WifiSettingsForm({ initialData }: { initialData: WifiSettingsData }) {
  const queryClient = useQueryClient();
  const [networkName, setNetworkName] = React.useState(initialData.networkName);
  const [password, setPassword] = React.useState(initialData.password ?? '');
  const [instructions, setInstructions] = React.useState(initialData.instructions ?? '');
  const [isEnabled, setIsEnabled] = React.useState(initialData.isEnabled);
  const [showPassword, setShowPassword] = React.useState(false);
  const [savedBanner, setSavedBanner] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: () =>
      operationsService.upsertWifiSettings({
        networkName,
        password,
        instructions,
        isEnabled,
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      setSavedBanner(true);
      await queryClient.invalidateQueries({ queryKey: ['wifi-settings'] });
    },
    onError: (e) => {
      setSavedBanner(false);
      setErrorMsg(extractApiErrorMessage(e));
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-[#10B981]" />
            Guest Wi-Fi Credentials
          </span>
          <Badge variant={isEnabled ? 'green' : 'neutral'}>
            {isEnabled ? 'Published on QR Menu' : 'Hidden'}
          </Badge>
        </CardTitle>
        <CardDescription>
          Encrypted at rest in MongoDB and shared securely only with diners scanning a table QR code.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
          <input
            id="wifi-enabled"
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="h-4 w-4"
          />
          <label htmlFor="wifi-enabled" className="text-xs font-semibold text-[#111827]">
            Display Guest Wi-Fi details on customer QR pages
          </label>
        </div>

        <div>
          <label className="text-xs font-semibold text-[#111827]">Network Name (SSID)</label>
          <input
            type="text"
            value={networkName}
            onChange={(e) => setNetworkName(e.target.value)}
            placeholder="e.g., BistroGuest_5G"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="text-xs font-semibold text-[#111827]">Wi-Fi Password</label>
          <div className="mt-1 flex gap-2">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank if open network"
              className="w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-[#111827]">
            Connection Instructions (optional)
          </label>
          <input
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Complimentary 2-hour high-speed dining Wi-Fi"
            className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
          />
        </div>

        {savedBanner && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-[#10B981]">
            Wi-Fi settings saved &amp; encrypted.
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
            {errorMsg}
          </div>
        )}

        <Button
          type="button"
          disabled={!networkName.trim() || saveMutation.isPending}
          onClick={() => saveMutation.mutate()}
        >
          <Save className="h-4 w-4" />
          Save Wi-Fi Settings
        </Button>
      </CardContent>
    </Card>
  );
}

export default function OwnerWifiPage() {
  const wifiQuery = useQuery({
    queryKey: ['wifi-settings'],
    queryFn: () => operationsService.getWifiSettings(),
  });

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.WIFI_MANAGE]}>
      <div className="space-y-6">
        <PageHeader
          title="Guest Wi-Fi Management"
          description="Publish guest Wi-Fi SSID and password inside table QR experiences."
        />

        {wifiQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={3} />
        ) : wifiQuery.error ? (
          <ErrorState
            message={extractApiErrorMessage(wifiQuery.error)}
            onRetry={() => void wifiQuery.refetch()}
          />
        ) : wifiQuery.data ? (
          <WifiSettingsForm
            key={wifiQuery.data.updatedAt ?? 'initial'}
            initialData={wifiQuery.data}
          />
        ) : null}
      </div>
    </ProtectedRoute>
  );
}
