'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Info, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { PageHeader } from '@/components/common/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PERMISSIONS } from '@/constants/permissions';
import { extractApiErrorMessage } from '@/lib/api-client';
import { billingService } from '@/services/billing.service';
import { PaymentRecord } from '@/types/operations';

export default function OwnerPaymentsPage() {
  const queryClient = useQueryClient();
  const [refundTarget, setRefundTarget] = React.useState<PaymentRecord | null>(null);
  const [refundAmount, setRefundAmount] = React.useState('');
  const [refundReason, setRefundReason] = React.useState('');
  const [actionError, setActionError] = React.useState<string | null>(null);

  const paymentsQuery = useQuery({
    queryKey: ['owner-payments'],
    queryFn: () => billingService.listPayments({ limit: 50 }),
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      billingService.refundPayment(refundTarget!.id, {
        amount: refundAmount ? Number(refundAmount) : undefined,
        reason: refundReason.trim(),
      }),
    onSuccess: async () => {
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-bills'] }),
      ]);
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const payments = paymentsQuery.data?.items ?? [];
  const gw = paymentsQuery.data?.gatewayConfig;

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.BILLING_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Payments & Gateway Ledger"
          description="Track cash settlements, verified online payments, refunds, and gateway credentials."
        />

        {gw && (
          <Card className="border-blue-200 bg-blue-50/50">
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
              <div className="flex items-center gap-2 text-[#1E3A8A]">
                <Info className="h-4 w-4 text-[#2563EB]" />
                <span>
                  Cash counter payments are <strong>always active</strong>. Online gateways require server
                  API secrets in `.env`:
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant={gw.providers.RAZORPAY.configured ? 'green' : 'neutral'}>
                  Razorpay: {gw.providers.RAZORPAY.configured ? 'Configured' : 'Unconfigured'}
                </Badge>
                <Badge variant={gw.providers.CASHFREE.configured ? 'green' : 'neutral'}>
                  Cashfree: {gw.providers.CASHFREE.configured ? 'Configured' : 'Unconfigured'}
                </Badge>
              </div>
            </CardContent>
          </Card>
        )}

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {actionError}
          </div>
        )}

        <Card>
          <CardContent className="space-y-3 p-5">
            {paymentsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : paymentsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(paymentsQuery.error)}
                onRetry={() => void paymentsQuery.refetch()}
              />
            ) : payments.length === 0 ? (
              <div className="py-12 text-center">
                <CreditCard className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  No payment transactions recorded yet.
                </p>
              </div>
            ) : (
              payments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={p.provider === 'CASH' ? 'green' : 'purple'}>
                        {p.provider}
                      </Badge>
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
                      <span className="font-mono text-xs text-[#64748B]">
                        #{p.id.slice(-8)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#111827]">
                      Amount:{' '}
                      <strong>
                        {p.currency} {p.amount.toFixed(2)}
                      </strong>
                      {p.refundedAmount > 0 && (
                        <span className="ml-2 text-[#EF4444]">
                          (Refunded: {p.currency} {p.refundedAmount.toFixed(2)})
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {new Date(p.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {(p.status === 'PAID' || p.status === 'PARTIALLY_REFUNDED') && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRefundTarget(p);
                        setRefundAmount(String(p.amount - p.refundedAmount));
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Refund
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Dialog open={Boolean(refundTarget)} onOpenChange={(o) => !o && setRefundTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Record Refund</DialogTitle>
              <DialogDescription>
                Max refundable:{' '}
                {refundTarget
                  ? `${refundTarget.currency} ${(
                      refundTarget.amount - refundTarget.refundedAmount
                    ).toFixed(2)}`
                  : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-[#111827]">Amount</label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#111827]">Reason</label>
                <input
                  type="text"
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Item unavailable / customer adjustment"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setRefundTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!refundReason.trim() || refundMutation.isPending}
                  onClick={() => refundMutation.mutate()}
                >
                  Confirm Refund
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
