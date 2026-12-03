'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Cloud,
  CreditCard,
  Database,
  Mail,
  Radio,
  Send,
  XCircle,
} from 'lucide-react';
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
import { adminService } from '@/services/admin.service';

export default function SuperAdminIntegrationsPage() {
  const [testEmail, setTestEmail] = React.useState('');
  const [emailStatus, setEmailStatus] = React.useState<string | null>(null);
  const [emailError, setEmailError] = React.useState<string | null>(null);

  const integrationsQuery = useQuery({
    queryKey: ['admin', 'integrations'],
    queryFn: () => adminService.getIntegrations(),
  });

  const testEmailMutation = useMutation({
    mutationFn: () => adminService.sendTestEmail(testEmail),
    onSuccess: (res) => {
      setEmailError(null);
      setEmailStatus(
        res.mode === 'smtp'
          ? 'SMTP test email delivered successfully.'
          : 'Dev preview mode active — email preview logged and available in Email & Notifications.'
      );
    },
    onError: (e) => {
      setEmailStatus(null);
      setEmailError(extractApiErrorMessage(e));
    },
  });

  const data = integrationsQuery.data;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_SETTINGS_MANAGE]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Third-Party Integrations"
          description="Live server configuration status across database, realtime sockets, media storage, email, and payment providers."
        />

        {integrationsQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={4} />
        ) : integrationsQuery.error || !data ? (
          <ErrorState
            message={
              integrationsQuery.error
                ? extractApiErrorMessage(integrationsQuery.error)
                : undefined
            }
            onRetry={() => void integrationsQuery.refetch()}
          />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {/* MongoDB Atlas */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Database className="h-5 w-5 text-[#10B981]" />
                  <Badge variant={data.database.status === 'connected' ? 'green' : 'red'}>
                    {data.database.status}
                  </Badge>
                </div>
                <CardTitle className="mt-2">{data.database.name}</CardTitle>
                <CardDescription>Primary multi-tenant transactional datastore</CardDescription>
              </CardHeader>
            </Card>

            {/* Socket.IO */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Radio className="h-5 w-5 text-[#2563EB]" />
                  <Badge variant={data.realtime.initialized ? 'green' : 'yellow'}>
                    {data.realtime.initialized ? 'Active' : 'Idle'}
                  </Badge>
                </div>
                <CardTitle className="mt-2">{data.realtime.name}</CardTitle>
                <CardDescription>
                  {data.realtime.connectedClients} live WebSocket client(s) connected
                </CardDescription>
              </CardHeader>
            </Card>

            {/* Cloudinary */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Cloud className="h-5 w-5 text-[#8B5CF6]" />
                  <Badge variant={data.mediaStorage.configured ? 'green' : 'yellow'}>
                    {data.mediaStorage.configured ? 'Configured' : 'Placeholder Mode'}
                  </Badge>
                </div>
                <CardTitle className="mt-2">{data.mediaStorage.name}</CardTitle>
                <CardDescription>
                  Active storage mode: <strong>{data.mediaStorage.mode}</strong>
                </CardDescription>
              </CardHeader>
            </Card>

            {/* Email Delivery */}
            <Card className="md:col-span-2">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Mail className="h-5 w-5 text-[#F97316]" />
                    <CardTitle>{data.emailDelivery.name}</CardTitle>
                  </div>
                  <Badge variant={data.emailDelivery.provider === 'smtp' ? 'green' : 'orange'}>
                    Provider: {data.emailDelivery.provider}
                  </Badge>
                </div>
                <CardDescription>
                  Sender: <strong>{data.emailDelivery.fromAddress}</strong>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="email"
                    value={testEmail}
                    onChange={(e) => setTestEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="flex-1 rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                  />
                  <Button
                    type="button"
                    disabled={!testEmail.trim() || testEmailMutation.isPending}
                    onClick={() => testEmailMutation.mutate()}
                  >
                    <Send className="h-4 w-4" />
                    Send Test Email
                  </Button>
                </div>
                {emailStatus && (
                  <p className="text-xs font-medium text-[#10B981]">{emailStatus}</p>
                )}
                {emailError && (
                  <p className="text-xs font-medium text-[#EF4444]">{emailError}</p>
                )}
              </CardContent>
            </Card>

            {/* Payment Gateways */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-[#EC4899]" />
                  <CardTitle>Payment Gateways</CardTitle>
                </div>
                <CardDescription>Online credentials verified strictly via `.env`</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span>Cash Counter Settlement</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#10B981]">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Enabled
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Razorpay Gateway</span>
                  {data.payments.providers.RAZORPAY.configured ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#10B981]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Configured
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#64748B]">
                      <XCircle className="h-3.5 w-3.5" /> Unconfigured
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span>Cashfree Gateway</span>
                  {data.payments.providers.CASHFREE.configured ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#10B981]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Configured
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#64748B]">
                      <XCircle className="h-3.5 w-3.5" /> Unconfigured
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
