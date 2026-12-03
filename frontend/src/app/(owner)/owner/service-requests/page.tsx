'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, HandPlatter, Play } from 'lucide-react';
import * as React from 'react';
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
import { ServiceRequestStatus } from '@/types/operations';

export default function OwnerServiceRequestsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<'' | ServiceRequestStatus>('');
  const [actionError, setActionError] = React.useState<string | null>(null);
  const { connected } = useOperationsSocket();

  const requestsQuery = useQuery({
    queryKey: ['service-requests', statusFilter],
    queryFn: () =>
      operationsService.listServiceRequests(
        statusFilter ? { status: statusFilter } : undefined
      ),
    refetchInterval: connected ? 15000 : 6000,
  });

  const invalidate = async () => {
    setActionError(null);
    await queryClient.invalidateQueries({ queryKey: ['service-requests'] });
  };

  const acceptMutation = useMutation({
    mutationFn: (id: string) => operationsService.acceptServiceRequest(id),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const progressMutation = useMutation({
    mutationFn: (id: string) => operationsService.startServiceRequest(id),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => operationsService.completeServiceRequest(id),
    onSuccess: invalidate,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const requests = requestsQuery.data ?? [];

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Table Service Requests"
          description="Monitor live guest requests from table QR scans and dispatch floor staff."
          badge={<Badge variant="pink">{requests.filter((r) => r.status === 'PENDING').length} Pending</Badge>}
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-wrap gap-2">
              {(['', 'PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED'] as const).map((st) => (
                <Button
                  key={st || 'ALL'}
                  type="button"
                  size="sm"
                  variant={statusFilter === st ? 'default' : 'outline'}
                  onClick={() => setStatusFilter(st)}
                >
                  {st || 'All'}
                </Button>
              ))}
            </div>

            {requestsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : requestsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(requestsQuery.error)}
                onRetry={() => void requestsQuery.refetch()}
              />
            ) : requests.length === 0 ? (
              <div className="py-12 text-center">
                <HandPlatter className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  No service requests match this filter.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">
                          Table {req.tableNumber}
                        </span>
                        <Badge variant="pink">{req.requestType.replace(/_/g, ' ')}</Badge>
                        <Badge
                          variant={
                            req.status === 'COMPLETED'
                              ? 'green'
                              : req.status === 'PENDING'
                                ? 'red'
                                : 'orange'
                          }
                        >
                          {req.status}
                        </Badge>
                      </div>
                      {req.description && (
                        <p className="mt-1 text-xs text-[#64748B]">{req.description}</p>
                      )}
                      <p className="mt-1 text-[11px] text-[#94A3B8]">
                        {new Date(req.createdAt).toLocaleString()}
                        {req.assignedToName ? ` · Assigned to ${req.assignedToName}` : ''}
                      </p>
                    </div>

                    {req.status !== 'COMPLETED' && req.status !== 'CANCELLED' && (
                      <div className="flex flex-wrap gap-2">
                        {req.status === 'PENDING' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => acceptMutation.mutate(req.id)}
                          >
                            Accept
                          </Button>
                        )}
                        {(req.status === 'PENDING' || req.status === 'ACCEPTED') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="orange"
                            onClick={() => progressMutation.mutate(req.id)}
                          >
                            <Play className="h-3.5 w-3.5" />
                            In Progress
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => completeMutation.mutate(req.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
