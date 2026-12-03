'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, ShieldCheck, Sliders } from 'lucide-react';
import * as React from 'react';
import { ChangePasswordCard } from '@/components/auth/change-password-card';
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

interface SettingsFormProps {
  initial: {
    defaultTrialDays: number;
    gracePeriodDays: number;
    maintenanceMode: boolean;
    supportEmail: string;
    allowSelfServiceRegistration: boolean;
  };
}

function PlatformSettingsForm({ initial }: SettingsFormProps) {
  const queryClient = useQueryClient();
  const [trialDays, setTrialDays] = React.useState(String(initial.defaultTrialDays));
  const [graceDays, setGraceDays] = React.useState(String(initial.gracePeriodDays));
  const [supportEmail, setSupportEmail] = React.useState(initial.supportEmail);
  const [maintenanceMode, setMaintenanceMode] = React.useState(initial.maintenanceMode);
  const [allowSignup, setAllowSignup] = React.useState(initial.allowSelfServiceRegistration);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);
  const [errMsg, setErrMsg] = React.useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      adminService.updatePlatformSettings({
        defaultTrialDays: Number(trialDays),
        gracePeriodDays: Number(graceDays),
        supportEmail,
        maintenanceMode,
        allowSelfServiceRegistration: allowSignup,
      }),
    onSuccess: async () => {
      setErrMsg(null);
      setSavedMsg('Global platform settings saved.');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'platform-settings'] });
    },
    onError: (e) => {
      setSavedMsg(null);
      setErrMsg(extractApiErrorMessage(e));
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sliders className="h-5 w-5 text-[#8B5CF6]" />
          Global SaaS Configuration
        </CardTitle>
        <CardDescription>
          Control default trial length, grace period window, and platform registration switches.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="text-xs font-semibold text-[#111827]">Default Trial Days</label>
            <input
              type="number"
              min={1}
              max={365}
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#111827]">Grace Period Days</label>
            <input
              type="number"
              min={0}
              max={90}
              value={graceDays}
              onChange={(e) => setGraceDays(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#111827]">Support Email</label>
            <input
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 text-xs font-semibold text-[#111827]">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={allowSignup}
              onChange={(e) => setAllowSignup(e.target.checked)}
            />
            Allow Self-Service Restaurant Registration
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
            />
            Platform Maintenance Banner Mode
          </label>
        </div>

        {savedMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-[#10B981]">
            {savedMsg}
          </div>
        )}
        {errMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#EF4444]">
            {errMsg}
          </div>
        )}

        <Button type="button" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
          <Save className="h-4 w-4" />
          Save Platform Settings
        </Button>
      </CardContent>
    </Card>
  );
}

export default function SuperAdminSettingsPage() {
  const settingsQuery = useQuery({
    queryKey: ['admin', 'platform-settings'],
    queryFn: () => adminService.getPlatformSettings(),
  });

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_SETTINGS_MANAGE]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Platform Settings & Security"
          description="Global SaaS configuration, Super Admin provisioning policy, and credential security."
          badge={<Badge variant="purple">Platform Admin</Badge>}
        />

        {settingsQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={3} />
        ) : settingsQuery.error ? (
          <ErrorState
            message={extractApiErrorMessage(settingsQuery.error)}
            onRetry={() => void settingsQuery.refetch()}
          />
        ) : settingsQuery.data ? (
          <PlatformSettingsForm
            key={settingsQuery.data.supportEmail + settingsQuery.data.defaultTrialDays}
            initial={settingsQuery.data}
          />
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#2563EB]" />
              Super Admin Provisioning Policy
            </CardTitle>
            <CardDescription>
              Super Admin accounts cannot be created via public signup or restaurant invitations.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs text-[#64748B]">
            Use the backend CLI bootstrap script (`npm run seed:super-admin`) with
            environment-provided credentials to provision platform administrators safely.
          </CardContent>
        </Card>

        <ChangePasswordCard />
      </div>
    </ProtectedRoute>
  );
}
