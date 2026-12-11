'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Globe,
  QrCode,
  Save,
  Trash2,
  Utensils,
} from 'lucide-react';
import * as React from 'react';
import { ChangePasswordCard } from '@/components/auth/change-password-card';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { OrderSoundSettingsCard } from '@/components/notifications/order-sound-settings-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { USER_ROLES } from '@/constants/roles';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { restaurantService } from '@/services/restaurant.service';
import { QrPrintLayout, RestaurantSettingsData } from '@/types/phase3';

function RestaurantSettingsForm({
  settings,
  canUpdate,
  onSaved,
}: {
  settings: RestaurantSettingsData;
  canUpdate: boolean;
  onSaved: () => Promise<void>;
}) {
  const [general, setGeneral] = React.useState(settings.general);
  const [dining, setDining] = React.useState(settings.dining);
  const [qr, setQr] = React.useState(settings.qr);
  const [notifications, setNotifications] = React.useState(settings.notifications);

  const [saving, setSaving] = React.useState(false);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      await restaurantService.updateSettings({
        general,
        dining,
        qr: {
          ...qr,
          customBaseUrl: qr.customBaseUrl?.trim() || undefined,
        },
        notifications,
      });
      await onSaved();
      setSuccessMsg('Restaurant settings updated successfully.');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {successMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-[#10B981]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {successMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
          {errorMsg}
        </div>
      )}

      {/* A. General Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-[#2563EB]" />
            A. General Settings
          </CardTitle>
          <CardDescription>Localization, currency, and regional defaults</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Display Name</label>
            <Input
              disabled={!canUpdate}
              value={general.displayName ?? ''}
              onChange={(e) => setGeneral({ ...general, displayName: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Timezone</label>
            <Input
              disabled={!canUpdate}
              value={general.timezone}
              onChange={(e) => setGeneral({ ...general, timezone: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Currency</label>
            <Input
              disabled={!canUpdate}
              value={general.currency}
              onChange={(e) => setGeneral({ ...general, currency: e.target.value.toUpperCase() })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Language</label>
            <Input
              disabled={!canUpdate}
              value={general.language}
              onChange={(e) => setGeneral({ ...general, language: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#111827]">Default Country</label>
            <Input
              disabled={!canUpdate}
              value={general.defaultCountry}
              onChange={(e) => setGeneral({ ...general, defaultCountry: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      {/* B. Dining Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Utensils className="h-5 w-5 text-[#10B981]" />
            B. Dining &amp; Table Session Settings
          </CardTitle>
          <CardDescription>Control capacity defaults, reservations, and session lifecycle</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Default Table Capacity</label>
              <Input
                type="number"
                min={1}
                max={50}
                disabled={!canUpdate}
                value={dining.defaultTableCapacity}
                onChange={(e) =>
                  setDining({ ...dining, defaultTableCapacity: Number(e.target.value) || 4 })
                }
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">
                Table Session Expiry (Minutes)
              </label>
              <Input
                type="number"
                min={15}
                max={1440}
                disabled={!canUpdate}
                value={dining.sessionExpiryMinutes}
                onChange={(e) =>
                  setDining({ ...dining, sessionExpiryMinutes: Number(e.target.value) || 180 })
                }
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                key: 'reservationsEnabled' as const,
                label: 'Enable Table Reservations',
              },
              {
                key: 'qrOrderingReady' as const,
                label: 'Enable QR Ordering Readiness',
              },
              {
                key: 'allowMultipleActiveSessions' as const,
                label: 'Allow Multiple Active Sessions per Table',
              },
              {
                key: 'cleaningWorkflowEnabled' as const,
                label: 'Transition Closed Tables to CLEANING Status',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-xs font-semibold text-[#111827]"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  disabled={!canUpdate}
                  checked={dining[item.key]}
                  onChange={(e) => setDining({ ...dining, [item.key]: e.target.checked })}
                  className="h-4 w-4 rounded border-[#E5E7EB]"
                />
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* C. QR Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#EC4899]" />
            C. QR Display &amp; Print Settings
          </CardTitle>
          <CardDescription>Default card formatting and destination base URL</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">Default Print Layout</label>
              <select
                disabled={!canUpdate}
                value={qr.printLayout}
                onChange={(e) =>
                  setQr({ ...qr, printLayout: e.target.value as QrPrintLayout })
                }
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827]"
              >
                <option value="MINIMAL_WHITE">Template 1 — Minimal White Card</option>
                <option value="BRANDED_COLOR">Template 2 — Colourful Branded Card</option>
                <option value="TENT_CARD">Template 3 — Premium Tent Card</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#111827]">
                Custom QR Base URL (Optional)
              </label>
              <Input
                type="url"
                disabled={!canUpdate}
                placeholder="https://menu.yourrestaurant.com"
                value={qr.customBaseUrl ?? ''}
                onChange={(e) => setQr({ ...qr, customBaseUrl: e.target.value })}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-xs font-semibold text-[#111827]">
              <span>Show Restaurant Name on QR Card</span>
              <input
                type="checkbox"
                disabled={!canUpdate}
                checked={qr.showRestaurantName}
                onChange={(e) => setQr({ ...qr, showRestaurantName: e.target.checked })}
                className="h-4 w-4 rounded border-[#E5E7EB]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-xs font-semibold text-[#111827]">
              <span>Show Table Number on QR Card</span>
              <input
                type="checkbox"
                disabled={!canUpdate}
                checked={qr.showTableNumber}
                onChange={(e) => setQr({ ...qr, showTableNumber: e.target.checked })}
                className="h-4 w-4 rounded border-[#E5E7EB]"
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* D. Notification Preferences */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#F97316]" />
            D. Notification Triggers (Preparation)
          </CardTitle>
          <CardDescription>
            Preferences saved for upcoming real-time floor &amp; reservation alert delivery
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {[
            { key: 'onNewTableSession' as const, label: 'New Table Session Opened' },
            { key: 'onTableReservation' as const, label: 'New Table Reservation' },
            { key: 'onSessionClosure' as const, label: 'Table Session Closed' },
            { key: 'onTableStatusChange' as const, label: 'Table Status Changed' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3 text-xs font-semibold text-[#111827]"
            >
              <span>{item.label}</span>
              <input
                type="checkbox"
                disabled={!canUpdate}
                checked={notifications[item.key]}
                onChange={(e) =>
                  setNotifications({ ...notifications, [item.key]: e.target.checked })
                }
                className="h-4 w-4 rounded border-[#E5E7EB]"
              />
            </label>
          ))}
        </CardContent>
      </Card>

      {canUpdate && (
        <div className="flex justify-end">
          <Button type="submit" size="lg" disabled={saving}>
            <Save className="h-4 w-4" />
            {saving ? 'Saving Settings...' : 'Save Restaurant Settings'}
          </Button>
        </div>
      )}
    </form>
  );
}

function AccountDeletionRequestCard() {
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const deletionQuery = useQuery({
    queryKey: ['restaurant', 'deletion-request'],
    queryFn: () => restaurantService.getDeletionRequest(),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      restaurantService.submitDeletionRequest({
        confirmText: confirmText.trim(),
        reason: reason.trim() || undefined,
      }),
    onSuccess: async () => {
      setErrorMsg(null);
      setConfirmText('');
      setReason('');
      setSuccessMsg(
        'Your deletion request has been submitted to Super Admin. Your ID and restaurant data will be permanently deleted once approved.'
      );
      await queryClient.invalidateQueries({ queryKey: ['restaurant', 'deletion-request'] });
    },
    onError: (err) => {
      setSuccessMsg(null);
      setErrorMsg(extractApiErrorMessage(err));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => restaurantService.cancelDeletionRequest(),
    onSuccess: async () => {
      setErrorMsg(null);
      setSuccessMsg('Pending deletion request withdrawn.');
      await queryClient.invalidateQueries({ queryKey: ['restaurant', 'deletion-request'] });
    },
    onError: (err) => setErrorMsg(extractApiErrorMessage(err)),
  });

  const latest = deletionQuery.data;

  return (
    <Card className="border-rose-200 bg-rose-50/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-rose-900">
          <Trash2 className="h-5 w-5 text-rose-600" />
          Request Account &amp; Data Deletion
        </CardTitle>
        <CardDescription className="text-rose-800/80">
          Submit a request to permanently delete your restaurant ID, owner account, menus, tables,
          orders, and billing records. Deletion takes effect after Super Admin approval.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {successMsg}
          </div>
        )}

        {latest?.status === 'PENDING' ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="yellow">PENDING ADMIN APPROVAL</Badge>
                <span className="font-bold text-amber-950">
                  Requested {new Date(latest.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
              <p className="text-amber-900">
                Your restaurant ID and data are scheduled for permanent deletion once reviewed and
                approved by Super Admin.
              </p>
              {latest.reason && (
                <p className="text-amber-800">Reason: {latest.reason}</p>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Withdraw Request'}
            </Button>
          </div>
        ) : (
          <>
            {latest?.status === 'REJECTED' && (
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
                <span className="font-bold">Previous request declined:</span>{' '}
                {latest.adminNote || 'Declined by platform administrator.'}
              </div>
            )}

            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-white p-3.5 text-xs text-rose-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p>
                Once Super Admin approves this request, your account and all restaurant data will be
                permanently erased and cannot be recovered.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#374151]">
                  Reason for deletion (optional)
                </label>
                <Input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Closing restaurant or switching platform"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#374151]">
                  Type <span className="font-mono font-bold text-rose-600">DELETE</span> to confirm
                </label>
                <Input
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="DELETE"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="destructive"
                disabled={
                  confirmText.trim().toUpperCase() !== 'DELETE' || submitMutation.isPending
                }
                onClick={() => submitMutation.mutate()}
              >
                <Trash2 className="h-4 w-4" />
                {submitMutation.isPending
                  ? 'Submitting Request...'
                  : 'Request Account & Data Deletion'}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function OwnerSettingsPage() {
  const queryClient = useQueryClient();
  const { activeMembership, hasPermission } = useAuth();
  const canUpdateSettings = hasPermission(PERMISSIONS.RESTAURANT_SETTINGS_UPDATE);

  const { data: settings, isLoading, error, refetch } = useQuery({
    queryKey: ['restaurant', 'settings', activeMembership?.restaurantId],
    queryFn: () => restaurantService.getSettings(),
    enabled: Boolean(activeMembership?.restaurantId),
  });

  return (
    <ProtectedRoute allowedRoles={[USER_ROLES.OWNER, USER_ROLES.MANAGER]}>
      <div className="space-y-8">
        <PageHeader
          title="Restaurant Settings & Security"
          description="Configure general localization, dining session policies, QR defaults, and account security."
          badge={<Badge variant="purple">{activeMembership?.restaurantName}</Badge>}
        />

        {isLoading ? (
          <LoadingState label="Loading restaurant settings..." />
        ) : error || !settings ? (
          <ErrorState
            message={error ? extractApiErrorMessage(error) : 'Could not load settings'}
            onRetry={() => void refetch()}
          />
        ) : (
          <RestaurantSettingsForm
            key={settings._id}
            settings={settings}
            canUpdate={canUpdateSettings}
            onSaved={async () => {
              await queryClient.invalidateQueries({ queryKey: ['restaurant', 'settings'] });
            }}
          />
        )}

        <OrderSoundSettingsCard />

        <ChangePasswordCard />

        {activeMembership?.role === USER_ROLES.OWNER && <AccountDeletionRequestCard />}
      </div>
    </ProtectedRoute>
  );
}
