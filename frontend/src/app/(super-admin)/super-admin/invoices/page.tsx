'use client';

import { useQuery } from '@tanstack/react-query';
import { CreditCard, Receipt } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';

export default function SuperAdminInvoicesPage() {
  const [tab, setTab] = React.useState<'INVOICES' | 'PAYMENTS'>('INVOICES');

  const invoicesQuery = useQuery({
    queryKey: ['admin', 'invoices'],
    queryFn: () => adminService.listInvoices({ limit: 50 }),
    enabled: tab === 'INVOICES',
  });

  const paymentsQuery = useQuery({
    queryKey: ['admin', 'payments'],
    queryFn: () => adminService.listPayments({ limit: 50 }),
    enabled: tab === 'PAYMENTS',
  });

  return (
    <ProtectedRoute
      requireSuperAdmin
      requireActiveRestaurant={false}
      requiredPermissions={[PERMISSIONS.ADMIN_RESTAURANTS_READ]}
    >
      <div className="space-y-6">
        <PageHeader
          title="Invoices & Platform Payments Ledger"
          description="Monitor real tenant bills and cash/online payment transactions across Smart Restaurant OS."
          actions={
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={tab === 'INVOICES' ? 'default' : 'outline'}
                onClick={() => setTab('INVOICES')}
              >
                <Receipt className="h-4 w-4" />
                Bills &amp; Invoices
              </Button>
              <Button
                type="button"
                size="sm"
                variant={tab === 'PAYMENTS' ? 'default' : 'outline'}
                onClick={() => setTab('PAYMENTS')}
              >
                <CreditCard className="h-4 w-4" />
                Payment Transactions
              </Button>
            </div>
          }
        />

        <Card>
          <CardContent className="space-y-3 p-5">
            {tab === 'INVOICES' ? (
              invoicesQuery.isLoading ? (
                <LoadingState variant="skeleton" rows={4} />
              ) : invoicesQuery.error ? (
                <ErrorState
                  message={extractApiErrorMessage(invoicesQuery.error)}
                  onRetry={() => void invoicesQuery.refetch()}
                />
              ) : (invoicesQuery.data?.items ?? []).length === 0 ? (
                <p className="py-12 text-center text-xs text-[#64748B]">
                  No restaurant invoices generated yet.
                </p>
              ) : (
                invoicesQuery.data!.items.map((bill) => (
                  <div
                    key={bill.id}
                    className="flex flex-col gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111827]">
                          {bill.billNumber}
                        </span>
                        <Badge variant="purple">
                          {bill.restaurant?.name ?? 'Tenant'}
                        </Badge>
                        <Badge
                          variant={
                            bill.paymentStatus === 'PAID'
                              ? 'green'
                              : bill.paymentStatus === 'REFUNDED'
                                ? 'red'
                                : 'orange'
                          }
                        >
                          {bill.paymentStatus}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Table {bill.tableNumber} · {new Date(bill.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <p className="text-sm font-extrabold text-[#111827]">
                        {bill.currency} {bill.totalAmount.toFixed(2)}
                      </p>
                      <p className="text-[#64748B]">
                        Paid: {bill.currency} {bill.paidAmount.toFixed(2)}
                      </p>
                    </div>
                  </div>
                ))
              )
            ) : paymentsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : paymentsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(paymentsQuery.error)}
                onRetry={() => void paymentsQuery.refetch()}
              />
            ) : (paymentsQuery.data?.items ?? []).length === 0 ? (
              <p className="py-12 text-center text-xs text-[#64748B]">
                No payment transactions recorded yet.
              </p>
            ) : (
              paymentsQuery.data!.items.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-2 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={p.provider === 'CASH' ? 'green' : 'default'}>
                        {p.provider}
                      </Badge>
                      <Badge variant="purple">{p.restaurant?.name ?? 'Tenant'}</Badge>
                      <Badge
                        variant={
                          p.status === 'PAID'
                            ? 'green'
                            : p.status === 'REFUNDED' || p.status === 'FAILED'
                              ? 'red'
                              : 'orange'
                        }
                      >
                        {p.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Bill: {p.bill?.billNumber ?? '—'} · {new Date(p.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="text-sm font-extrabold text-[#111827]">
                      {p.currency} {p.amount.toFixed(2)}
                    </p>
                    {p.refundedAmount > 0 && (
                      <p className="text-[#EF4444]">
                        Refunded: {p.currency} {p.refundedAmount.toFixed(2)}
                      </p>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
