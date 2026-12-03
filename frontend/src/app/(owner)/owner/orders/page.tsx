'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Receipt } from 'lucide-react';
import { useRouter } from 'next/navigation';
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
import { APP_ROUTES } from '@/constants/routes';
import { useOperationsSocket } from '@/hooks/use-operations-socket';
import { extractApiErrorMessage } from '@/lib/api-client';
import { billingService } from '@/services/billing.service';
import { ordersService } from '@/services/orders.service';
import { OrderLifecycleStatus } from '@/types/operations';

export default function OwnerOrdersPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = React.useState<'' | OrderLifecycleStatus>('');
  const [search, setSearch] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const { connected } = useOperationsSocket();

  const ordersQuery = useQuery({
    queryKey: ['owner-orders', statusFilter, search],
    queryFn: () =>
      ordersService.listOrders({
        status: statusFilter || undefined,
        search: search || undefined,
        limit: 50,
      }),
    refetchInterval: connected ? 20000 : 8000,
  });

  const transitionMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderLifecycleStatus }) =>
      ordersService.updateOrderStatus(id, { status }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['owner-orders'] });
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const generateBillMutation = useMutation({
    mutationFn: (tableSessionId: string) => billingService.generateBill({ tableSessionId }),
    onSuccess: () => router.push(APP_ROUTES.OWNER_BILLING),
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const orders = ordersQuery.data?.items ?? [];

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.ORDERS_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Live Orders Ledger"
          description="Monitor active QR dine-in orders, advance kitchen states, or generate bills."
          badge={
            <Badge variant={connected ? 'green' : 'yellow'}>
              {connected ? 'Socket Live' : 'Polling'}
            </Badge>
          }
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SearchBar
                value={search}
                onChange={setSearch}
                placeholder="Search order #, table #, guest name..."
                className="w-full sm:w-80"
              />
              <div className="flex flex-wrap gap-1.5">
                {(['', 'RECEIVED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'] as const).map(
                  (st) => (
                    <Button
                      key={st || 'ALL'}
                      type="button"
                      size="sm"
                      variant={statusFilter === st ? 'default' : 'outline'}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st || 'All'}
                    </Button>
                  )
                )}
              </div>
            </div>

            {ordersQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={5} />
            ) : ordersQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(ordersQuery.error)}
                onRetry={() => void ordersQuery.refetch()}
              />
            ) : orders.length === 0 ? (
              <div className="py-12 text-center">
                <ClipboardList className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">No matching orders</p>
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#111827]">
                          {order.orderNumber}
                        </span>
                        <Badge variant="neutral">Table {order.tableNumber}</Badge>
                        <Badge
                          variant={
                            order.status === 'SERVED'
                              ? 'green'
                              : order.status === 'READY'
                                ? 'purple'
                                : order.status === 'CANCELLED'
                                  ? 'red'
                                  : order.status === 'PREPARING'
                                    ? 'orange'
                                    : 'default'
                          }
                        >
                          {order.status}
                        </Badge>
                        <Badge variant={order.paymentStatus === 'PAID' ? 'green' : 'yellow'}>
                          {order.paymentStatus}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#64748B]">
                        {order.items.map((i) => `${i.quantity}x ${i.itemName}`).join(', ')}
                      </p>
                      <p className="text-xs font-semibold text-[#111827]">
                        Total: {order.currency} {order.totalAmount.toFixed(2)} ·{' '}
                        <span className="font-normal text-[#64748B]">
                          {new Date(order.createdAt).toLocaleString()}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {order.status === 'RECEIVED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="orange"
                          onClick={() =>
                            transitionMutation.mutate({ id: order.id, status: 'PREPARING' })
                          }
                        >
                          Start Preparing
                        </Button>
                      )}
                      {order.status === 'PREPARING' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            transitionMutation.mutate({ id: order.id, status: 'READY' })
                          }
                        >
                          Mark Ready
                        </Button>
                      )}
                      {order.status === 'READY' && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            transitionMutation.mutate({ id: order.id, status: 'SERVED' })
                          }
                        >
                          Mark Served
                        </Button>
                      )}
                      {order.status !== 'SERVED' && order.status !== 'CANCELLED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            transitionMutation.mutate({ id: order.id, status: 'CANCELLED' })
                          }
                        >
                          Cancel
                        </Button>
                      )}
                      {order.status !== 'CANCELLED' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => generateBillMutation.mutate(order.tableSessionId)}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Bill
                        </Button>
                      )}
                    </div>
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
