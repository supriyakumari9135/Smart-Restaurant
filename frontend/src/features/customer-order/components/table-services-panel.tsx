'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  CreditCard,
  HandPlatter,
  Receipt,
  Star,
  Wifi,
} from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { extractApiErrorMessage } from '@/lib/api-client';
import { operationsService } from '@/services/operations.service';
import { ServiceRequestType } from '@/types/operations';

interface CustomerTableServicesBarProps {
  restaurantSlug: string;
  qrToken: string;
  tableNumber: string;
  sessionActive: boolean;
  currency: string;
}

const SERVICE_OPTIONS: { type: ServiceRequestType; label: string }[] = [
  { type: 'CALL_WAITER', label: 'Call Waiter' },
  { type: 'WATER', label: 'Water Refill' },
  { type: 'CUTLERY', label: 'Cutlery / Napkins' },
  { type: 'EXTRA_PLATE', label: 'Extra Plates' },
  { type: 'BILL', label: 'Request Paper Bill' },
  { type: 'ASSISTANCE', label: 'Other Assistance' },
];

export function CustomerTableServicesBar({
  restaurantSlug,
  qrToken,
  tableNumber,
  sessionActive,
  currency,
}: CustomerTableServicesBarProps) {
  const queryClient = useQueryClient();
  const [serviceOpen, setServiceOpen] = React.useState(false);
  const [wifiOpen, setWifiOpen] = React.useState(false);
  const [billOpen, setBillOpen] = React.useState(false);
  const [reviewOpen, setReviewOpen] = React.useState(false);

  const [selectedType, setSelectedType] = React.useState<ServiceRequestType>('CALL_WAITER');
  const [serviceNote, setServiceNote] = React.useState('');
  const [serviceMessage, setServiceMessage] = React.useState<string | null>(null);
  const [serviceError, setServiceError] = React.useState<string | null>(null);
  const [copiedWifi, setCopiedWifi] = React.useState(false);

  const [rating, setRating] = React.useState(5);
  const [reviewComment, setReviewComment] = React.useState('');
  const [reviewerName, setReviewerName] = React.useState('');
  const [reviewMessage, setReviewMessage] = React.useState<string | null>(null);
  const [reviewError, setReviewError] = React.useState<string | null>(null);

  const [onlinePayError, setOnlinePayError] = React.useState<string | null>(null);

  const serviceRequestsQuery = useQuery({
    queryKey: ['public-service-requests', restaurantSlug, qrToken],
    queryFn: () => operationsService.listPublicServiceRequests(restaurantSlug, qrToken),
    enabled: Boolean(restaurantSlug && qrToken && sessionActive),
    refetchInterval: serviceOpen ? 8000 : false,
  });

  const wifiQuery = useQuery({
    queryKey: ['public-wifi', restaurantSlug, qrToken],
    queryFn: () => operationsService.getPublicWifi(restaurantSlug, qrToken),
    enabled: Boolean(restaurantSlug && qrToken && wifiOpen),
  });

  const billQuery = useQuery({
    queryKey: ['public-bill', restaurantSlug, qrToken],
    queryFn: () => operationsService.getPublicBill(restaurantSlug, qrToken),
    enabled: Boolean(restaurantSlug && qrToken && billOpen),
  });

  const requestMutation = useMutation({
    mutationFn: () =>
      operationsService.createPublicServiceRequest(restaurantSlug, {
        qrToken,
        requestType: selectedType,
        description: serviceNote.trim() || undefined,
      }),
    onSuccess: () => {
      setServiceError(null);
      setServiceMessage('Your request was sent to our floor team.');
      setServiceNote('');
      void queryClient.invalidateQueries({
        queryKey: ['public-service-requests', restaurantSlug, qrToken],
      });
    },
    onError: (err) => {
      setServiceMessage(null);
      setServiceError(extractApiErrorMessage(err));
    },
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      operationsService.createPublicReview(restaurantSlug, {
        qrToken,
        customerName: reviewerName.trim() || undefined,
        overallRating: rating,
        comment: reviewComment.trim() || undefined,
      }),
    onSuccess: () => {
      setReviewError(null);
      setReviewMessage('Thank you! Your review has been shared with the restaurant.');
      setReviewComment('');
    },
    onError: (err) => {
      setReviewMessage(null);
      setReviewError(extractApiErrorMessage(err));
    },
  });

  const onlinePayMutation = useMutation({
    mutationFn: ({ billId, provider }: { billId: string; provider: 'RAZORPAY' | 'CASHFREE' }) =>
      operationsService.createPublicPaymentIntent(restaurantSlug, qrToken, {
        billId,
        provider,
        idempotencyKey: `cust-${billId}-${Date.now()}`,
      }),
    onError: (err) => setOnlinePayError(extractApiErrorMessage(err)),
  });

  const handleCopyWifi = async (password: string) => {
    try {
      await navigator.clipboard.writeText(password);
      setCopiedWifi(true);
      window.setTimeout(() => setCopiedWifi(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          disabled={!sessionActive}
          onClick={() => {
            setServiceMessage(null);
            setServiceError(null);
            setServiceOpen(true);
          }}
          className="flex items-center justify-center gap-2 rounded-2xl border border-pink-100 bg-[#FFF1F5] px-3 py-2.5 text-xs font-bold text-[#111827] transition hover:brightness-95 disabled:opacity-50"
        >
          <HandPlatter className="h-4 w-4 shrink-0 text-[#EC4899]" />
          <span className="truncate">Call Waiter / Service</span>
        </button>

        <button
          type="button"
          onClick={() => setWifiOpen(true)}
          className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-100 bg-[#ECFDF5] px-3 py-2.5 text-xs font-bold text-[#111827] transition hover:brightness-95"
        >
          <Wifi className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span className="truncate">Guest Wi-Fi</span>
        </button>

        <button
          type="button"
          disabled={!sessionActive}
          onClick={() => {
            setOnlinePayError(null);
            setBillOpen(true);
          }}
          className="flex items-center justify-center gap-2 rounded-2xl border border-blue-100 bg-[#EFF6FF] px-3 py-2.5 text-xs font-bold text-[#111827] transition hover:brightness-95 disabled:opacity-50"
        >
          <Receipt className="h-4 w-4 shrink-0 text-[#2563EB]" />
          <span className="truncate">View Bill</span>
        </button>

        <button
          type="button"
          disabled={!sessionActive}
          onClick={() => {
            setReviewMessage(null);
            setReviewError(null);
            setReviewOpen(true);
          }}
          className="flex items-center justify-center gap-2 rounded-2xl border border-amber-100 bg-[#FFFBEB] px-3 py-2.5 text-xs font-bold text-[#111827] transition hover:brightness-95 disabled:opacity-50"
        >
          <Star className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span className="truncate">Feedback</span>
        </button>
      </div>

      {/* Service Request Dialog */}
      <Dialog open={serviceOpen} onOpenChange={setServiceOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Table {tableNumber} Service Assistant</DialogTitle>
            <DialogDescription>
              Request water, cutlery, assistance, or call your table waiter directly.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {SERVICE_OPTIONS.map((opt) => (
                <Button
                  key={opt.type}
                  type="button"
                  size="sm"
                  variant={selectedType === opt.type ? 'default' : 'outline'}
                  onClick={() => setSelectedType(opt.type)}
                  className="justify-start"
                >
                  {opt.label}
                </Button>
              ))}
            </div>

            <input
              type="text"
              value={serviceNote}
              onChange={(e) => setServiceNote(e.target.value)}
              placeholder="Optional note (e.g., 2 extra glasses)"
              className="w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />

            {serviceMessage && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-[#10B981]">
                {serviceMessage}
              </div>
            )}
            {serviceError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
                {serviceError}
              </div>
            )}

            <Button
              type="button"
              className="w-full"
              disabled={requestMutation.isPending}
              onClick={() => requestMutation.mutate()}
            >
              Send Request to Staff
            </Button>

            {(serviceRequestsQuery.data ?? []).length > 0 && (
              <div className="space-y-2 border-t border-[#E5E7EB] pt-3">
                <p className="text-xs font-semibold text-[#64748B]">Recent Requests at Table</p>
                {serviceRequestsQuery.data!.slice(0, 4).map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-[#111827]">
                      {req.requestType.replace(/_/g, ' ')}
                    </span>
                    <Badge
                      variant={
                        req.status === 'COMPLETED'
                          ? 'green'
                          : req.status === 'PENDING'
                            ? 'orange'
                            : 'default'
                      }
                    >
                      {req.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Guest Wi-Fi Dialog */}
      <Dialog open={wifiOpen} onOpenChange={setWifiOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Restaurant Guest Wi-Fi</DialogTitle>
            <DialogDescription>Connect to complimentary Wi-Fi while dining.</DialogDescription>
          </DialogHeader>
          {wifiQuery.isLoading ? (
            <p className="text-xs text-[#64748B]">Checking Wi-Fi details...</p>
          ) : wifiQuery.data?.isEnabled && wifiQuery.data.networkName ? (
            <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4">
              <div>
                <p className="text-xs text-[#64748B]">Network (SSID)</p>
                <p className="text-base font-bold text-[#111827]">{wifiQuery.data.networkName}</p>
              </div>
              {wifiQuery.data.password && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs text-[#64748B]">Password</p>
                    <p className="font-mono text-sm font-semibold text-[#111827]">
                      {wifiQuery.data.password}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyWifi(wifiQuery.data!.password!)}
                  >
                    {copiedWifi ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              )}
              {wifiQuery.data.instructions && (
                <p className="text-xs text-[#64748B]">{wifiQuery.data.instructions}</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-[#64748B]">
              Guest Wi-Fi credentials have not been published by this restaurant yet.
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Table Bill & Pay Dialog */}
      <Dialog open={billOpen} onOpenChange={setBillOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Table {tableNumber} Bill Summary</DialogTitle>
            <DialogDescription>
              Live itemized summary aggregated from your placed orders.
            </DialogDescription>
          </DialogHeader>
          {billQuery.isLoading ? (
            <p className="text-xs text-[#64748B]">Loading current bill...</p>
          ) : !billQuery.data?.bill ? (
            <p className="text-sm text-[#64748B]">
              No active bill yet. Place an order first to view your itemized bill.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#64748B]">
                  {billQuery.data.bill.billNumber}
                </span>
                <Badge variant={billQuery.data.bill.paymentStatus === 'PAID' ? 'green' : 'orange'}>
                  {billQuery.data.bill.paymentStatus}
                </Badge>
              </div>

              <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1">
                {billQuery.data.bill.lineItems.map((li, idx) => (
                  <div
                    key={`${li.orderId}-${idx}`}
                    className="flex items-center justify-between py-2 text-xs"
                  >
                    <span className="text-[#111827]">
                      {li.quantity}x {li.itemName}{' '}
                      <span className="text-[#64748B]">({li.orderNumber})</span>
                    </span>
                    <span className="font-semibold text-[#111827]">
                      {currency} {li.lineTotal.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#64748B]">
                  <span>Subtotal</span>
                  <span>
                    {currency} {billQuery.data.bill.subtotal.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Tax ({billQuery.data.bill.taxRatePercent}%)</span>
                  <span>
                    {currency} {billQuery.data.bill.taxAmount.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-[#64748B]">
                  <span>Service Charge ({billQuery.data.bill.serviceChargePercent}%)</span>
                  <span>
                    {currency} {billQuery.data.bill.serviceCharge.toFixed(2)}
                  </span>
                </div>
                {billQuery.data.bill.discountAmount > 0 && (
                  <div className="flex justify-between text-[#10B981]">
                    <span>Discount</span>
                    <span>
                      -{currency} {billQuery.data.bill.discountAmount.toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-extrabold text-[#111827]">
                  <span>Total Amount</span>
                  <span>
                    {currency} {billQuery.data.bill.totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              {billQuery.data.bill.paymentStatus !== 'PAID' && (
                <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3">
                  <p className="text-xs font-semibold text-[#111827]">Payment Options</p>
                  <p className="text-[11px] text-[#64748B]">
                    Pay at your table or request cash settlement from a staff member.
                  </p>
                  {onlinePayError && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      {onlinePayError}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={onlinePayMutation.isPending}
                      onClick={() =>
                        onlinePayMutation.mutate({
                          billId: billQuery.data!.bill!.id,
                          provider: 'RAZORPAY',
                        })
                      }
                    >
                      <CreditCard className="h-3.5 w-3.5" />
                      Pay Online (Razorpay)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setBillOpen(false);
                        setSelectedType('BILL');
                        setServiceOpen(true);
                      }}
                    >
                      Pay Cash to Waiter
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Customer Review Dialog */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Share Your Dining Feedback</DialogTitle>
            <DialogDescription>
              Let the restaurant know how your food and table experience was today.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`rounded-lg border px-3 py-2 text-sm font-bold ${
                    star <= rating
                      ? 'border-amber-300 bg-amber-50 text-amber-600'
                      : 'border-[#E5E7EB] bg-white text-[#64748B]'
                  }`}
                >
                  ★ {star}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              placeholder="Your name (optional)"
              className="w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="What did you enjoy most?"
              className="w-full rounded-xl border border-[#E5E7EB] px-3 py-2 text-sm"
            />
            {reviewMessage && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-[#10B981]">
                {reviewMessage}
              </div>
            )}
            {reviewError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
                {reviewError}
              </div>
            )}
            <Button
              type="button"
              className="w-full"
              disabled={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate()}
            >
              Submit Review
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
