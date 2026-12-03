'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { SearchBar } from '@/components/common/search-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { useDebounce } from '@/hooks/use-debounce';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminAuditLogsPage() {
  const [actionSearch, setActionSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const debouncedAction = useDebounce(actionSearch, 300);

  const logsQuery = useQuery({
    queryKey: ['admin', 'audit-logs', debouncedAction, page],
    queryFn: () =>
      adminService.listAuditLogs({
        page,
        limit: 25,
        action: debouncedAction || undefined,
      }),
  });

  const logs = logsQuery.data?.items ?? [];
  const meta = logsQuery.data?.meta;

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_DASHBOARD_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Security & Operational Audit Logs"
          description="Immutable audit trail across authentication, role changes, subscriptions, and force overrides."
          badge={<Badge variant="orange">Compliance Trail</Badge>}
        />

        <Card>
          <CardContent className="space-y-4 p-5">
            <SearchBar
              value={actionSearch}
              onChange={(v) => {
                setActionSearch(v);
                setPage(1);
              }}
              placeholder="Filter by action (e.g., admin., bill., table.session)..."
              className="w-full sm:w-96"
            />

            {logsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={5} />
            ) : logsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(logsQuery.error)}
                onRetry={() => void logsQuery.refetch()}
              />
            ) : logs.length === 0 ? (
              <div className="py-12 text-center">
                <Activity className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">No audit logs found.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {logs.map((log) => (
                  <div
                    key={log._id}
                    className="flex flex-col gap-1 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="default">{log.action}</Badge>
                        <span className="font-semibold text-[#111827]">{log.targetType}</span>
                        {log.restaurantId?.name && (
                          <Badge variant="purple">{log.restaurantId.name}</Badge>
                        )}
                      </div>
                      <p className="text-[#64748B]">
                        Actor: {log.actorUserId?.name ?? 'System / Public'}{' '}
                        {log.actorUserId?.email ? `(${log.actorUserId.email})` : ''}
                      </p>
                    </div>
                    <span className="text-[#64748B]">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {meta && meta.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-[#64748B]">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
