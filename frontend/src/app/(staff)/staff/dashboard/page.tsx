'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  HandPlatter,
  Play,
  Plus,
  Sparkles,
  Utensils,
} from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { useOperationsSocket } from '@/hooks/use-operations-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-provider';
import { operationsService } from '@/services/operations.service';
import { ordersService } from '@/services/orders.service';
import { useUiStore } from '@/stores/ui-store';
import { ServiceRequestStatus, StaffTaskType } from '@/types/operations';

export default function StaffDashboardPage() {
  const queryClient = useQueryClient();
  const { activeMembership, hasPermission } = useAuth();
  const activeTab = useUiStore((s) => s.waiterActiveTab);
  const setWaiterAlertCount = useUiStore((s) => s.setWaiterAlertCount);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [taskModalOpen, setTaskModalOpen] = React.useState(false);
  const [newTaskTitle, setNewTaskTitle] = React.useState('');
  const [newTaskDesc, setNewTaskDesc] = React.useState('');
  const [newTaskType, setNewTaskType] = React.useState<StaffTaskType>('ASSISTANCE');

  const { connected } = useOperationsSocket();

  const servingQueueQuery = useQuery({
    queryKey: ['serving-queue'],
    queryFn: () => operationsService.getServingQueue(),
    refetchInterval: connected ? 15000 : 6000,
  });

  const serviceRequestsQuery = useQuery({
    queryKey: ['service-requests'],
    queryFn: () => operationsService.listServiceRequests(),
    refetchInterval: connected ? 15000 : 6000,
  });

  const tasksQuery = useQuery({
    queryKey: ['staff-tasks'],
    queryFn: () => operationsService.listStaffTasks(),
    refetchInterval: connected ? 20000 : 8000,
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => operationsService.listNotifications(),
    refetchInterval: connected ? 20000 : 10000,
  });

  const invalidateAll = async () => {
    setActionError(null);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['serving-queue'] }),
      queryClient.invalidateQueries({ queryKey: ['service-requests'] }),
      queryClient.invalidateQueries({ queryKey: ['staff-tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };

  const markServedMutation = useMutation({
    mutationFn: (orderId: string) =>
      ordersService.updateOrderStatus(orderId, { status: 'SERVED' }),
    onSuccess: invalidateAll,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const markCleanedMutation = useMutation({
    mutationFn: (tableId: string) => operationsService.markTableCleaned(tableId),
    onSuccess: invalidateAll,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const acceptReqMutation = useMutation({
    mutationFn: (id: string) => operationsService.acceptServiceRequest(id),
    onSuccess: invalidateAll,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const progressReqMutation = useMutation({
    mutationFn: (id: string) => operationsService.startServiceRequest(id),
    onSuccess: invalidateAll,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const completeReqMutation = useMutation({
    mutationFn: (id: string) => operationsService.completeServiceRequest(id),
    onSuccess: invalidateAll,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ServiceRequestStatus }) =>
      operationsService.updateStaffTaskStatus(id, status),
    onSuccess: invalidateAll,
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const createTaskMutation = useMutation({
    mutationFn: () =>
      operationsService.createStaffTask({
        taskType: newTaskType,
        title: newTaskTitle,
        description: newTaskDesc || undefined,
        priority: 'NORMAL',
      }),
    onSuccess: async () => {
      setTaskModalOpen(false);
      setNewTaskTitle('');
      setNewTaskDesc('');
      await invalidateAll();
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => operationsService.markAllNotificationsRead(),
    onSuccess: invalidateAll,
  });

  const readyOrders = servingQueueQuery.data?.readyOrders ?? [];
  const cleaningTables = servingQueueQuery.data?.cleaningTables ?? [];
  const openServiceRequests = (serviceRequestsQuery.data ?? []).filter(
    (r) => r.status !== 'COMPLETED' && r.status !== 'CANCELLED'
  );
  const completedRequests = (serviceRequestsQuery.data ?? []).filter(
    (r) => r.status === 'COMPLETED'
  );
  const alertCount =
    readyOrders.length +
    openServiceRequests.length +
    (notificationsQuery.data?.unreadCount ?? 0);

  React.useEffect(() => {
    setWaiterAlertCount(alertCount);
  }, [alertCount, setWaiterAlertCount]);

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.TABLES_READ]}>
      <>
        <div className="space-y-5">
          {/* Status Header */}
          <Card className="border-[#E5E7EB] bg-white shadow-xs">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <h1 className="text-lg font-extrabold text-[#111827]">
                  {activeMembership?.restaurantName ?? 'Floor Shift'} — Waiter &amp; Service Hub
                </h1>
                <p className="text-xs text-[#64748B]">
                  Assigned Tables:{' '}
                  {servingQueueQuery.data?.myAssignments.assignedTableIds.length ?? 0} · Sections:{' '}
                  {servingQueueQuery.data?.myAssignments.assignedSectionIds.length ?? 0}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={connected ? 'green' : 'yellow'}>
                  {connected ? 'Live Sync' : 'Polling'}
                </Badge>
                <Badge variant="orange">{readyOrders.length} Ready Orders</Badge>
                <Badge variant="pink">{openServiceRequests.length} Open Requests</Badge>
              </div>
            </CardContent>
          </Card>

          {actionError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
              {actionError}
            </div>
          )}

          {/* Tab 1: Serving Queue & Cleaning Tables */}
          {activeTab === 'serving' && (
            <div className="space-y-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2">
                      <Utensils className="h-4 w-4 text-[#10B981]" />
                      Ready for Serving ({readyOrders.length})
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {servingQueueQuery.isLoading ? (
                    <LoadingState variant="skeleton" rows={3} />
                  ) : servingQueueQuery.error ? (
                    <ErrorState
                      message={extractApiErrorMessage(servingQueueQuery.error)}
                      onRetry={() => void servingQueueQuery.refetch()}
                    />
                  ) : readyOrders.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#64748B]">
                      All ready kitchen orders have been served.
                    </p>
                  ) : (
                    readyOrders.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#111827]">
                              Table {order.tableNumber}
                            </span>
                            <Badge variant="green">READY</Badge>
                            <Badge variant="neutral">{order.orderNumber}</Badge>
                          </div>
                          <p className="mt-1 text-xs text-[#64748B]">
                            {order.items
                              .map((i) => `${i.quantity}x ${i.itemName}`)
                              .join(' · ')}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          disabled={markServedMutation.isPending}
                          onClick={() => markServedMutation.mutate(order.id)}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Mark Served
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-[#8B5CF6]" />
                    Tables Awaiting Cleaning ({cleaningTables.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {cleaningTables.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#64748B]">
                      No tables currently flagged for cleaning.
                    </p>
                  ) : (
                    cleaningTables.map((tbl) => (
                      <div
                        key={tbl.id}
                        className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white p-3.5"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#111827]">
                            {tbl.displayName} (Table {tbl.tableNumber})
                          </p>
                          <p className="text-xs text-[#64748B]">{tbl.floor}</p>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={markCleanedMutation.isPending}
                          onClick={() => markCleanedMutation.mutate(tbl.id)}
                        >
                          Mark Cleaned &amp; Available
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* Tab 2: Live Customer Service Requests */}
          {activeTab === 'requests' && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <HandPlatter className="h-4 w-4 text-[#EC4899]" />
                  Live Customer Requests ({openServiceRequests.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {serviceRequestsQuery.isLoading ? (
                  <LoadingState variant="skeleton" rows={3} />
                ) : openServiceRequests.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">
                    No active customer service requests.
                  </p>
                ) : (
                  openServiceRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#111827]">
                            Table {req.tableNumber}
                          </span>
                          <Badge variant="pink">{req.requestType.replace(/_/g, ' ')}</Badge>
                          <Badge
                            variant={
                              req.status === 'PENDING'
                                ? 'red'
                                : req.status === 'IN_PROGRESS'
                                  ? 'orange'
                                  : 'default'
                            }
                          >
                            {req.status}
                          </Badge>
                        </div>
                        {req.description && (
                          <p className="mt-1 text-xs text-[#64748B]">{req.description}</p>
                        )}
                        {req.assignedToName && (
                          <p className="mt-1 text-[11px] font-medium text-[#2563EB]">
                            Assigned: {req.assignedToName}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {req.status === 'PENDING' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => acceptReqMutation.mutate(req.id)}
                          >
                            Accept
                          </Button>
                        )}
                        {(req.status === 'PENDING' || req.status === 'ACCEPTED') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="orange"
                            onClick={() => progressReqMutation.mutate(req.id)}
                          >
                            <Play className="h-3.5 w-3.5" />
                            In Progress
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => completeReqMutation.mutate(req.id)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete
                        </Button>
                      </div>
                    </div>
                  ))
                )}

                {completedRequests.length > 0 && (
                  <p className="pt-2 text-xs text-[#64748B]">
                    Recently completed today: {completedRequests.length}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Tab 3: Staff Shift Tasks */}
          {activeTab === 'tasks' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardList className="h-4 w-4 text-[#2563EB]" />
                  Shift Tasks
                </CardTitle>
                {hasPermission(PERMISSIONS.STAFF_MANAGE) && (
                  <Button type="button" size="sm" onClick={() => setTaskModalOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Add Task
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                {tasksQuery.isLoading ? (
                  <LoadingState variant="skeleton" rows={3} />
                ) : (tasksQuery.data ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">
                    No floor tasks queued right now.
                  </p>
                ) : (
                  (tasksQuery.data ?? []).map((task) => (
                    <div
                      key={task.id}
                      className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#111827]">{task.title}</span>
                          <Badge variant={task.priority === 'HIGH' ? 'red' : 'neutral'}>
                            {task.taskType}
                          </Badge>
                          <Badge variant={task.status === 'COMPLETED' ? 'green' : 'orange'}>
                            {task.status}
                          </Badge>
                        </div>
                        {task.description && (
                          <p className="mt-1 text-xs text-[#64748B]">{task.description}</p>
                        )}
                      </div>

                      {task.status !== 'COMPLETED' && task.status !== 'CANCELLED' && (
                        <div className="flex gap-2">
                          {task.status === 'PENDING' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                updateTaskMutation.mutate({ id: task.id, status: 'ACCEPTED' })
                              }
                            >
                              Accept
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                              updateTaskMutation.mutate({ id: task.id, status: 'COMPLETED' })
                            }
                          >
                            Complete
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {/* Tab 4: Real-time Notifications */}
          {activeTab === 'alerts' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="h-4 w-4 text-[#F97316]" />
                  Floor Notifications ({notificationsQuery.data?.unreadCount ?? 0} unread)
                </CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => markAllReadMutation.mutate()}
                >
                  <CheckCheck className="h-4 w-4" />
                  Mark All Read
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {(notificationsQuery.data?.items ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#64748B]">No alerts yet.</p>
                ) : (
                  (notificationsQuery.data?.items ?? []).map((n) => (
                    <div
                      key={n._id}
                      className={`rounded-xl border p-3.5 ${
                        n.isRead ? 'border-[#E5E7EB] bg-white' : 'border-blue-200 bg-blue-50/50'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#111827]">{n.title}</p>
                      <p className="mt-0.5 text-xs text-[#64748B]">{n.message}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Add Shift Task Modal */}
        <Dialog open={taskModalOpen} onOpenChange={setTaskModalOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Floor Shift Task</DialogTitle>
              <DialogDescription>Add an actionable task for floor staff.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#111827]">Task Type</label>
                <select
                  value={newTaskType}
                  onChange={(e) => setNewTaskType(e.target.value as StaffTaskType)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
                >
                  <option value="ASSISTANCE">Assistance</option>
                  <option value="CLEANING">Table Cleaning</option>
                  <option value="SERVING">Serving</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-[#111827]">Title</label>
                <input
                  type="text"
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g., Refill cutlery caddy at Patio section"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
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
                  Create Task
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </>
    </ProtectedRoute>
  );
}
