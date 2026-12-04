'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { useOperationsSocket } from '@/hooks/use-operations-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { operationsService } from '@/services/operations.service';

export default function OwnerNotificationsPage() {
  const queryClient = useQueryClient();
  useOperationsSocket();

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => operationsService.listNotifications(),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => operationsService.markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => operationsService.markAllNotificationsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const rawItems = notificationsQuery.data?.items;
  const items = Array.isArray(rawItems) ? rawItems : [];
  const unread = notificationsQuery.data?.unreadCount ?? 0;

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.NOTIFICATIONS_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Notifications Inbox"
          description="Live order alerts, service request pings, payment confirmations, and review notifications."
          badge={<Badge variant={unread > 0 ? 'orange' : 'green'}>{unread} Unread</Badge>}
          actions={
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={unread === 0 || markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
            >
              <CheckCheck className="h-4 w-4" />
              Mark All Read
            </Button>
          }
        />

        <Card>
          <CardContent className="space-y-2.5 p-5">
            {notificationsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : notificationsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(notificationsQuery.error)}
                onRetry={() => void notificationsQuery.refetch()}
              />
            ) : items.length === 0 ? (
              <div className="py-12 text-center">
                <Bell className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  Your notification feed is clear.
                </p>
              </div>
            ) : (
              items.map((n) => (
                <div
                  key={n._id}
                  className={`flex flex-col gap-2 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    n.isRead ? 'border-[#E5E7EB] bg-white' : 'border-blue-200 bg-blue-50/50'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#111827]">{n.title}</span>
                      <Badge variant="neutral">{n.type}</Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">{n.message}</p>
                    <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {!n.isRead && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => markReadMutation.mutate(n._id)}
                    >
                      Mark Read
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
