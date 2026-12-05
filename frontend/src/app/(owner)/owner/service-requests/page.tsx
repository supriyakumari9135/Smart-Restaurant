'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardList, HandPlatter, Play, Plus } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PERMISSIONS } from '@/constants/permissions';
import { useOperationsSocket } from '@/hooks/use-operations-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { operationsService } from '@/services/operations.service';
import { ServiceRequestStatus, StaffTaskType } from '@/types/operations';

export default function OwnerServiceRequestsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<'' | ServiceRequestStatus>('');
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [taskModalOpen, setTaskModalOpen] = React.useState(false);
  const [newTaskType, setNewTaskType] = React.useState<StaffTaskType>('CLEANING');
  const [newTaskTitle, setNewTaskTitle] = React.useState('');
  const [newTaskDesc, setNewTaskDesc] = React.useState('');
  const { connected } = useOperationsSocket();

  const requestsQuery = useQuery({
    queryKey: ['service-requests', statusFilter],
    queryFn: () =>
      operationsService.listServiceRequests(
        statusFilter ? { status: statusFilter } : undefined
      ),
    refetchInterval: connected ? 15000 : 6000,
  });

  const tasksQuery = useQuery({
    queryKey: ['staff-tasks', 'owner'],
    queryFn: () => operationsService.listStaffTasks(),
    refetchInterval: connected ? 15000 : 6000,
  });

  const invalidate = async () => {
    setActionError(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['service-requests'] }),
      queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
    ]);
  };

  const createTaskMutation = useMutation({
    mutationFn: () =>
      operationsService.createStaffTask({
        taskType: newTaskType,
        title: newTaskTitle.trim(),
        description: newTaskDesc.trim() || undefined,
        priority: 'NORMAL',
      }),
    onSuccess: async () => {
      setTaskModalOpen(false);
      setNewTaskTitle('');
      setNewTaskDesc('');
      await invalidate();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4 text-[#2563EB]" />
              Staff Shift Tasks
            </CardTitle>
            <Button type="button" size="sm" onClick={() => setTaskModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Task
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {tasksQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={3} />
            ) : (tasksQuery.data ?? []).length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B]">
                No staff tasks created yet. Click &ldquo;Add Task&rdquo; to assign a floor task.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(tasksQuery.data ?? []).map((task, idx) => (
                  <div
                    key={task.id ?? (task as { _id?: string })._id ?? `task-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-3.5"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">{task.title}</span>
                        <Badge variant="neutral">{task.taskType}</Badge>
                        <Badge
                          variant={
                            task.status === 'COMPLETED'
                              ? 'green'
                              : task.status === 'IN_PROGRESS'
                                ? 'orange'
                                : 'yellow'
                          }
                        >
                          {task.status}
                        </Badge>
                      </div>
                      {task.description && (
                        <p className="mt-1 text-xs text-[#64748B]">{task.description}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={taskModalOpen} onOpenChange={setTaskModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Staff Task</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-[#111827]">Task Type</label>
              <select
                value={newTaskType}
                onChange={(e) => setNewTaskType(e.target.value as StaffTaskType)}
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
              >
                <option value="CLEANING">Table Cleaning</option>
                <option value="ASSISTANCE">Assistance</option>
                <option value="SERVING">Serving</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-[#111827]">Title</label>
              <Input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="e.g., Clean Table T-1 and reset cutlery"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#111827]">Details (optional)</label>
              <textarea
                rows={2}
                value={newTaskDesc}
                onChange={(e) => setNewTaskDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTaskModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!newTaskTitle.trim() || createTaskMutation.isPending}
                onClick={() => createTaskMutation.mutate()}
              >
                {createTaskMutation.isPending ? 'Creating...' : 'Create Task'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </ProtectedRoute>
  );
}
