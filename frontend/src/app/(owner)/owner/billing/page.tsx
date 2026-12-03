'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Printer, Receipt } from 'lucide-react';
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
import { tablesService } from '@/services/tables.service';
import { BillRecord } from '@/types/operations';

export default function OwnerBillingPage() {
  const queryClient = useQueryClient();
  const [selectedSessionId, setSelectedSessionId] = React.useState('');
  const [settleTarget, setSettleTarget] = React.useState<BillRecord | null>(null);
  const [discountInput, setDiscountInput] = React.useState('0');
  const [settleNotes, setSettleNotes] = React.useState('');
  const [previewBill, setPreviewBill] = React.useState<BillRecord | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const billsQuery = useQuery({
    queryKey: ['owner-bills'],
    queryFn: () => billingService.listBills({ limit: 50 }),
  });

  const sessionsQuery = useQuery({
    queryKey: ['table-sessions'],
    queryFn: () => tablesService.listActiveSessions(),
  });

  const generateMutation = useMutation({
    mutationFn: () => billingService.generateBill({ tableSessionId: selectedSessionId }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['owner-bills'] });
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const settleCashMutation = useMutation({
    mutationFn: () =>
      billingService.settleCashBill(settleTarget!.id, {
        discountAmount: Number(discountInput) > 0 ? Number(discountInput) : undefined,
        notes: settleNotes.trim() || undefined,
      }),
    onSuccess: async () => {
      setSettleTarget(null);
      setDiscountInput('0');
      setSettleNotes('');
      setActionError(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-bills'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['owner-orders'] }),
      ]);
    },
    onError: (e) => setActionError(extractApiErrorMessage(e)),
  });

  const bills = billsQuery.data?.items ?? [];
  const activeSessions = sessionsQuery.data ?? [];

  return (
    <ProtectedRoute requiredPermissions={[PERMISSIONS.BILLING_READ]}>
      <div className="space-y-6">
        <PageHeader
          title="Billing & Cash Settlement"
          description="Generate session invoices from order snapshots, print table bills, and record cash counter settlements."
        />

        {actionError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
            {actionError}
          </div>
        )}

        {/* Generate Bill from Active Table Session */}
        <Card>
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="text-xs font-semibold text-[#111827]">
                Generate / Refresh Bill for Active Table Session
              </label>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-sm"
              >
                <option value="">Select an active dining session...</option>
                {activeSessions.map((sess) => {
                  const sid = sess.id ?? sess._id;
                  return (
                    <option key={sid} value={sid}>
                      Table {sess.tableNumber ?? sid.slice(-4)} · Opened{' '}
                      {new Date(sess.openedAt).toLocaleTimeString()} ({sess.guestCount} guests)
                    </option>
                  );
                })}
              </select>
            </div>
            <Button
              type="button"
              disabled={!selectedSessionId || generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              <Receipt className="h-4 w-4" />
              Generate Bill
            </Button>
          </CardContent>
        </Card>

        {/* Bills List */}
        <Card>
          <CardContent className="space-y-3 p-5">
            {billsQuery.isLoading ? (
              <LoadingState variant="skeleton" rows={4} />
            ) : billsQuery.error ? (
              <ErrorState
                message={extractApiErrorMessage(billsQuery.error)}
                onRetry={() => void billsQuery.refetch()}
              />
            ) : bills.length === 0 ? (
              <div className="py-12 text-center">
                <Receipt className="mx-auto h-8 w-8 text-[#94A3B8]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">No bills generated yet.</p>
              </div>
            ) : (
              bills.map((bill) => (
                <div
                  key={bill.id}
                  className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#111827]">
                        {bill.billNumber}
                      </span>
                      <Badge variant="neutral">Table {bill.tableNumber}</Badge>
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
                      Orders: {bill.orderNumbers.join(', ')} · Total:{' '}
                      <strong className="text-[#111827]">
                        {bill.currency} {bill.totalAmount.toFixed(2)}
                      </strong>{' '}
                      · Paid: {bill.currency} {bill.paidAmount.toFixed(2)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewBill(bill)}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Receipt / Print
                    </Button>
                    {bill.paymentStatus !== 'PAID' && bill.status === 'OPEN' && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setSettleTarget(bill)}
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Settle Cash
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Cash Settlement Modal */}
        <Dialog open={Boolean(settleTarget)} onOpenChange={(o) => !o && setSettleTarget(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Settle Bill by Cash — {settleTarget?.billNumber}</DialogTitle>
              <DialogDescription>
                Balance due: {settleTarget?.currency}{' '}
                {settleTarget?.balanceDue.toFixed(2)}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#111827]">
                  Discount Amount (optional)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-[#111827]">Notes (optional)</label>
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="Cash received at front desk"
                  className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setSettleTarget(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={settleCashMutation.isPending}
                  onClick={() => settleCashMutation.mutate()}
                >
                  Confirm Cash Paid
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Printable Receipt Modal */}
        <Dialog open={Boolean(previewBill)} onOpenChange={(o) => !o && setPreviewBill(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Invoice {previewBill?.billNumber}</DialogTitle>
              <DialogDescription>
                Table {previewBill?.tableNumber} ({previewBill?.tableDisplayName})
              </DialogDescription>
            </DialogHeader>
            {previewBill && (
              <div className="space-y-4 text-xs">
                <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1">
                  {previewBill.lineItems.map((li, i) => (
                    <div key={`${li.orderId}-${i}`} className="flex justify-between py-2">
                      <span>
                        {li.quantity}x {li.itemName}
                      </span>
                      <span className="font-semibold">
                        {previewBill.currency} {li.lineTotal.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[#64748B]">
                    <span>Subtotal</span>
                    <span>
                      {previewBill.currency} {previewBill.subtotal.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>Tax ({previewBill.taxRatePercent}%)</span>
                    <span>
                      {previewBill.currency} {previewBill.taxAmount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>Service Charge ({previewBill.serviceChargePercent}%)</span>
                    <span>
                      {previewBill.currency} {previewBill.serviceCharge.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-bold text-[#111827]">
                    <span>Total</span>
                    <span>
                      {previewBill.currency} {previewBill.totalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>
                <div className="flex justify-end gap-2 print:hidden">
                  <Button type="button" variant="outline" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Print Receipt
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ProtectedRoute>
  );
}
