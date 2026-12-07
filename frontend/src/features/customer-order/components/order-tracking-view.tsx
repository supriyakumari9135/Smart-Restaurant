'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChefHat,
  Clock,
  RefreshCw,
  Star,
  Utensils,
  Wifi,
  XCircle,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { extractApiErrorMessage } from '@/lib/api-client';
import { customerOrderService } from '@/services/customer-order.service';
import { CustomerOrderSummary, PublicOrderStatus } from '@/types/phase5';

const TIMELINE_STEPS: {
  status: Exclude<PublicOrderStatus, 'CANCELLED'>;
  label: string;
  description: string;
}[] = [
  {
    status: 'RECEIVED',
    label: 'Order Received',
    description: 'Confirmed by restaurant and queued for kitchen.',
  },
  {
    status: 'PREPARING',
    label: 'Preparing',
    description: 'Kitchen team is freshly preparing your dishes.',
  },
  {
    status: 'READY',
    label: 'Ready to Serve',
    description: 'Packed / plated and ready to arrive at your table.',
  },
  {
    status: 'SERVED',
    label: 'Served',
    description: 'Delivered to your table. Enjoy your meal!',
  },
];

const STATUS_BADGE_MAP: Record<
  PublicOrderStatus,
  { label: string; variant: 'default' | 'orange' | 'green' | 'purple' | 'red' }
> = {
  RECEIVED: { label: 'Received', variant: 'default' },
  PREPARING: { label: 'Preparing', variant: 'orange' },
  READY: { label: 'Ready', variant: 'purple' },
  SERVED: { label: 'Served', variant: 'green' },
  CANCELLED: { label: 'Cancelled', variant: 'red' },
};

export function OrderTrackingView({
  order,
  restaurantSlug,
  orderAccessToken,
  justPlaced,
  realtimeConnected,
  tableMenuHref,
  onManualRefresh,
  isRefreshing,
}: {
  order: CustomerOrderSummary;
  restaurantSlug?: string;
  orderAccessToken?: string;
  justPlaced?: boolean;
  realtimeConnected: boolean;
  tableMenuHref?: string | null;
  onManualRefresh: () => void;
  isRefreshing: boolean;
}) {
  const queryClient = useQueryClient();
  const statusBadge = STATUS_BADGE_MAP[order.status];
  const activeStepIndex = TIMELINE_STEPS.findIndex((step) => step.status === order.status);

  const [overallRating, setOverallRating] = React.useState(5);
  const [itemRatingsMap, setItemRatingsMap] = React.useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const it of order.items) {
      initial[it.menuItemId] = 5;
    }
    return initial;
  });
  const [comment, setComment] = React.useState('');
  const [customerName, setCustomerName] = React.useState('');
  const [reviewSubmitted, setReviewSubmitted] = React.useState(false);
  const [reviewError, setReviewError] = React.useState<string | null>(null);

  const reviewMutation = useMutation({
    mutationFn: () =>
      customerOrderService.submitOrderReview(restaurantSlug!, orderAccessToken!, {
        customerName: customerName.trim() || undefined,
        overallRating,
        comment: comment.trim() || undefined,
        itemRatings: Object.entries(itemRatingsMap).map(([menuItemId, rating]) => ({
          menuItemId,
          rating,
        })),
      }),
    onSuccess: async () => {
      setReviewError(null);
      setReviewSubmitted(true);
      if (restaurantSlug) {
        await queryClient.invalidateQueries({ queryKey: ['public-customer-menu', restaurantSlug] });
      }
    },
    onError: (err) => setReviewError(extractApiErrorMessage(err)),
  });

  return (
    <div className="space-y-6">
      {justPlaced && order.status !== 'CANCELLED' && (
        <Card className="border-emerald-200 bg-emerald-50/70 shadow-xs">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#10B981] text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-[#111827]">
                  Order Placed Successfully!
                </h1>
                <p className="text-xs text-[#64748B]">
                  Order <span className="font-bold text-[#111827]">{order.orderNumber}</span> has
                  been sent to {order.restaurant.name} for Table {order.table.tableNumber}.
                </p>
              </div>
            </div>
            <Badge variant="green" className="self-start sm:self-center">
              Est. ~{order.estimatedPreparationTime} min
            </Badge>
          </CardContent>
        </Card>
      )}

      {/* Order Status & Live Connection Header */}
      <Card className="overflow-hidden border-[#E5E7EB]">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: order.restaurant.primaryColor || '#F97316' }}
        />
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {order.restaurant.logo ? (
                <Image
                  src={order.restaurant.logo}
                  alt={order.restaurant.name}
                  width={44}
                  height={44}
                  unoptimized
                  className="h-11 w-11 rounded-xl border border-[#E5E7EB] bg-white object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-[#F97316]">
                  <Utensils className="h-5 w-5" />
                </div>
              )}
              <div>
                <CardTitle className="text-lg">{order.orderNumber}</CardTitle>
                <CardDescription className="text-xs">
                  {order.restaurant.name} · Table {order.table.tableNumber} · Dine-In
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={realtimeConnected ? 'green' : 'neutral'}>
                <Wifi className="h-3 w-3" />
                {realtimeConnected ? 'Live Tracking' : 'Auto Refresh'}
              </Badge>
              <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {order.status === 'CANCELLED' ? (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-[#991B1B]">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#EF4444]" />
              <div>
                <p className="font-bold">This order has been cancelled.</p>
                <p className="mt-0.5 text-xs text-[#7F1D1D]">
                  Please speak with a dining room staff member if you need assistance or wish to
                  place a new order.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {TIMELINE_STEPS.map((step, index) => {
                const isDone = activeStepIndex >= index;
                const isCurrent = activeStepIndex === index;
                const historyMatch = order.statusHistory.find((h) => h.status === step.status);

                return (
                  <div
                    key={step.status}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                      isCurrent
                        ? 'border-[#F97316] bg-orange-50/60'
                        : isDone
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-[#E5E7EB] bg-[#F8FAFC]/60 opacity-65'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        isCurrent
                          ? 'bg-[#F97316] text-white'
                          : isDone
                            ? 'bg-[#10B981] text-white'
                            : 'bg-[#E5E7EB] text-[#64748B]'
                      }`}
                    >
                      {isDone ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-[#111827]">{step.label}</p>
                        {historyMatch && (
                          <span className="text-[11px] font-medium text-[#64748B]">
                            {new Date(historyMatch.changedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B]">{step.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
              Placed {new Date(order.createdAt).toLocaleString()}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={isRefreshing}
              onClick={onManualRefresh}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Refresh Status
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Immutable Order Itemized Summary */}
      <Card className="border-[#E5E7EB]">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ChefHat className="h-4 w-4 text-[#2563EB]" />
            Order Summary ({order.items.reduce((sum, i) => sum + i.quantity, 0)} items)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="divide-y divide-[#E5E7EB]">
            {order.items.map((item, idx) => (
              <div key={`${item.menuItemId}-${idx}`} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#111827]">
                      {item.quantity} × {item.itemName}
                      {item.selectedVariant ? ` — ${item.selectedVariant.name}` : ''}
                    </p>
                    {item.selectedVariant &&
                      (item.selectedVariant.size ||
                        item.selectedVariant.flavour ||
                        item.selectedVariant.portion) && (
                        <p className="mt-0.5 text-xs font-medium text-[#475569]">
                          {[
                            item.selectedVariant.size
                              ? `Size: ${item.selectedVariant.size}`
                              : null,
                            item.selectedVariant.flavour
                              ? `Flavour: ${item.selectedVariant.flavour}`
                              : null,
                            item.selectedVariant.portion
                              ? `Portion: ${item.selectedVariant.portion}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    {item.selectedAddons.length > 0 && (
                      <p className="mt-0.5 text-xs text-[#64748B]">
                        {item.selectedAddons
                          .map((a) =>
                            a.optionPrice > 0
                              ? `${a.optionName} (+${order.currency} ${a.optionPrice.toFixed(2)})`
                              : a.optionName
                          )
                          .join(', ')}
                      </p>
                    )}
                    {item.specialInstructions && (
                      <p className="mt-0.5 text-xs italic text-[#64748B]">
                        Note: &ldquo;{item.specialInstructions}&rdquo;
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 text-sm font-bold text-[#111827]">
                    {order.currency} {item.lineTotal.toFixed(2)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {order.specialInstructions && (
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#64748B]">
              <strong className="text-[#111827]">Order Instructions:</strong>{' '}
              {order.specialInstructions}
            </div>
          )}

          <div className="space-y-1.5 border-t border-[#E5E7EB] pt-3 text-xs">
            <div className="flex justify-between text-[#64748B]">
              <span>Subtotal</span>
              <span className="font-semibold text-[#111827]">
                {order.currency} {order.subtotal.toFixed(2)}
              </span>
            </div>
            {order.taxAmount > 0 && (
              <div className="flex justify-between text-[#64748B]">
                <span>Tax ({order.taxRatePercent}%)</span>
                <span>
                  {order.currency} {order.taxAmount.toFixed(2)}
                </span>
              </div>
            )}
            {order.serviceCharge > 0 && (
              <div className="flex justify-between text-[#64748B]">
                <span>Service Charge ({order.serviceChargePercent}%)</span>
                <span>
                  {order.currency} {order.serviceCharge.toFixed(2)}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-base font-extrabold text-[#111827]">
              <span>Total Amount</span>
              <span>
                {order.currency} {order.totalAmount.toFixed(2)}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Post-Completion Rating & Dish Reviews */}
      {order.status === 'SERVED' && restaurantSlug && orderAccessToken && (
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-orange-50/40 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Star className="h-5 w-5 fill-[#F59E0B] text-[#F59E0B]" />
              Rate Your Completed Order &amp; Dishes
            </CardTitle>
            <CardDescription>
              Your dish ratings help other guests and appear directly on every menu item.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {reviewSubmitted ? (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
                <p className="text-sm font-bold text-emerald-950">
                  Thank you! Your ratings have been published to the menu.
                </p>
                {tableMenuHref && (
                  <Link href={tableMenuHref} className="inline-block">
                    <Button type="button" size="sm" variant="orange">
                      View Updated Menu Ratings
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              <>
                {reviewError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
                    {reviewError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[#111827]">Overall Experience</p>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setOverallRating(star)}
                        className="rounded-lg p-1 transition hover:scale-110"
                        aria-label={`Rate overall ${star} stars`}
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= overallRating
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Per-Dish Star Ratings */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[#111827]">Rate Each Dish</p>
                  <div className="space-y-2">
                    {Array.from(
                      new Map(order.items.map((it) => [it.menuItemId, it])).values()
                    ).map((dish) => {
                      const currentDishRating = itemRatingsMap[dish.menuItemId] ?? 5;
                      return (
                        <div
                          key={dish.menuItemId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5"
                        >
                          <span className="text-xs font-semibold text-[#111827]">
                            {dish.itemName}
                          </span>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() =>
                                  setItemRatingsMap((prev) => ({
                                    ...prev,
                                    [dish.menuItemId]: star,
                                  }))
                                }
                                aria-label={`Rate ${dish.itemName} ${star} stars`}
                                className="p-0.5"
                              >
                                <Star
                                  className={`h-4 w-4 ${
                                    star <= currentDishRating
                                      ? 'fill-[#F59E0B] text-[#F59E0B]'
                                      : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <input
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your name (optional)"
                    className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                  />
                  <input
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Share a quick comment (optional)..."
                    className="rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                  />
                </div>

                <Button
                  type="button"
                  variant="orange"
                  className="w-full rounded-full"
                  disabled={reviewMutation.isPending}
                  onClick={() => reviewMutation.mutate()}
                >
                  {reviewMutation.isPending ? 'Submitting Review...' : 'Submit Order & Dish Ratings'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {tableMenuHref && (
        <div className="flex justify-center">
          <Link href={tableMenuHref}>
            <Button variant="orange" size="lg">
              Browse Menu & Order More
            </Button>
          </Link>
        </div>
      )}

      <p className="pt-1 text-center text-[11px] font-medium text-[#94A3B8]">
        Powered by <span className="font-bold text-[#EA580C]">Restroonly</span>
      </p>
    </div>
  );
}
