'use client';

import { useQuery } from '@tanstack/react-query';
import { Bell, Mail } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminNotificationsPage() {
  const notifQuery = useQuery({
    queryKey: ['admin', 'notifications-center'],
    queryFn: () => adminService.getNotificationsCenter(),
  });

  const data = notifQuery.data;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_DASHBOARD_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Email & Notifications Center"
          description="Monitor transactional emails and cross-tenant operational notification events."
          badge={
            data ? (
              <Badge variant="orange">Email Mode: {data.emailProvider}</Badge>
            ) : undefined
          }
        />

        {notifQuery.isLoading ? (
          <LoadingState variant="skeleton" rows={4} />
        ) : notifQuery.error || !data ? (
          <ErrorState
            message={notifQuery.error ? extractApiErrorMessage(notifQuery.error) : undefined}
            onRetry={() => void notifQuery.refetch()}
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#2563EB]" />
                  Recent Tenant Notifications
                </CardTitle>
                <CardDescription>
                  Orders, guest calls, reviews, and payment alerts stored in MongoDB
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.notifications.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">
                    No notifications stored yet.
                  </p>
                ) : (
                  data.notifications.map((n) => (
                    <div
                      key={n._id}
                      className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#111827]">{n.title}</span>
                        <Badge variant="purple">
                          {n.restaurantId?.name ?? n.type}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[#64748B]">{n.message}</p>
                      <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                        {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[#F97316]" />
                  Recent Email Dispatches / Dev Previews
                </CardTitle>
                <CardDescription>
                  Verification, staff invite, onboarding, and test emails rendered by the server
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.devEmailPreviews.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">
                    No recent dev email previews in memory.
                  </p>
                ) : (
                  data.devEmailPreviews.map((mail, idx) => (
                    <div
                      key={`${mail.to}-${idx}`}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#111827]">{mail.subject}</span>
                        <Badge variant="neutral">{mail.template}</Badge>
                      </div>
                      <p className="mt-1 text-[#64748B]">To: {mail.to}</p>
                      <p className="mt-0.5 text-[10px] text-[#94A3B8]">
                        {new Date(mail.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
