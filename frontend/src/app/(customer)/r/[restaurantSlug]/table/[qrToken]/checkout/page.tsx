'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DietaryBadge } from '@/features/menu/components/menu-badges';
import { extractApiErrorMessage } from '@/lib/api-client';
import { customerOrderService } from '@/services/customer-order.service';
import {
  buildCartContextKey,
  DEFAULT_EMPTY_CART,
  useCustomerCartStore,
} from '@/stores/customer-cart-store';

function createClientIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `ord-${crypto.randomUUID()}`;
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export default function CustomerCheckoutPage() {
  const params = useParams<{ restaurantSlug: string; qrToken: string }>();
  const router = useRouter();
  const restaurantSlug = decodeURIComponent(params?.restaurantSlug ?? '');
  const qrToken = decodeURIComponent(params?.qrToken ?? '');
  const contextKey = buildCartContextKey(restaurantSlug, qrToken);
  const backToMenuHref = `/r/${encodeURIComponent(restaurantSlug)}/table/${encodeURIComponent(qrToken)}`;

  const scopedCart = useCustomerCartStore(
    (state) => state.cartsByContext[contextKey] ?? DEFAULT_EMPTY_CART
  );
  const setCheckoutDraft = useCustomerCartStore((state) => state.setCheckoutDraft);
  const setLastOrder = useCustomerCartStore((state) => state.setLastOrder);
  const clearCart = useCustomerCartStore((state) => state.clearCart);

  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [idempotencyKey] = React.useState<string>(() => createClientIdempotencyKey());

  const qrQuery = useQuery({
    queryKey: ['public-qr-ordering-context', restaurantSlug, qrToken],
    queryFn: () => customerOrderService.resolveQrOrderingContext(restaurantSlug, qrToken),
    enabled: Boolean(restaurantSlug && qrToken),
    retry: false,
  });

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      customerOrderService.createOrder(restaurantSlug, {
        qrToken,
        idempotencyKey,
        customerName: scopedCart.customerName.trim() || undefined,
        customerPhone: scopedCart.customerPhone.trim() || undefined,
        specialInstructions: scopedCart.orderInstructions.trim() || undefined,
        items: scopedCart.items.map((entry) => ({
          menuItemId: entry.menuItemId,
          variantId: entry.selectedVariant?.variantId,
          quantity: entry.quantity,
          selectedAddons: entry.selectedAddons.map((group) => ({
            addonGroupId: group.addonGroupId,
            optionIds: group.options.map((o) => o.optionId),
          })),
          specialInstructions: entry.specialInstructions,
        })),
      }),
    onSuccess: (createdOrder) => {
      const token = createdOrder.orderAccessToken;
      if (token) {
        setLastOrder(contextKey, {
          orderAccessToken: token,
          orderNumber: createdOrder.orderNumber,
        });
      }
      clearCart(contextKey);
      if (token) {
        router.replace(
          `/r/${encodeURIComponent(restaurantSlug)}/order/${encodeURIComponent(token)}?placed=1&tableQr=${encodeURIComponent(qrToken)}`
        );
      }
    },
    onError: (err) => {
      setSubmitError(extractApiErrorMessage(err));
    },
  });

  if (qrQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <LoadingState label="Preparing checkout..." />
        </div>
      </main>
    );
  }

  if (qrQuery.isError || !qrQuery.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Checkout Unavailable"
            message={extractApiErrorMessage(qrQuery.error)}
          />
        </div>
      </main>
    );
  }

  const { restaurant, table, ordering, session } = qrQuery.data;
  const currency = restaurant.currency || 'INR';
  const subtotal = scopedCart.items.reduce(
    (sum, entry) => sum + entry.unitPrice * entry.quantity,
    0
  );
  const taxRatePercent = ordering.taxRatePercent ?? 0;
  const serviceChargePercent = ordering.serviceChargePercent ?? 0;
  const estimatedTax = taxRatePercent > 0 ? (subtotal * taxRatePercent) / 100 : 0;
  const estimatedService = serviceChargePercent > 0 ? (subtotal * serviceChargePercent) / 100 : 0;
  const estimatedTotal = subtotal + estimatedTax + estimatedService;

  if (scopedCart.items.length === 0) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] px-4 py-12">
        <div className="mx-auto max-w-md">
          <Card className="p-8 text-center">
            <ShoppingBag className="mx-auto mb-3 h-10 w-10 text-[#94A3B8]" />
            <h1 className="text-lg font-bold text-[#111827]">Your cart is empty</h1>
            <p className="mt-1 text-xs text-[#64748B]">
              Add items from the menu before checking out.
            </p>
            <Link href={backToMenuHref} className="mt-5 block">
              <Button variant="orange" className="w-full">
                Back to Menu
              </Button>
            </Link>
          </Card>
        </div>
      </main>
    );
  }

  const blockedReason = !session.isValid
    ? 'Table session is missing or expired. Please ask staff to activate your table.'
    : !ordering.canPlaceOrder
      ? 'This restaurant is currently not accepting new dine-in orders.'
      : null;

  return (
    <main className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Link href={backToMenuHref}>
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              Back to Menu
            </Button>
          </Link>
          <Badge variant="orange">Dine-In · Table {table.tableNumber}</Badge>
        </div>

        <Card className="border-[#E5E7EB]">
          <CardHeader>
            <CardTitle className="text-xl">Review &amp; Place Order</CardTitle>
            <CardDescription>
              {restaurant.displayName} · Table {table.tableNumber} ({table.floor})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {blockedReason && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]">
                {blockedReason}
              </div>
            )}

            {/* Itemized Review */}
            <div className="divide-y divide-[#E5E7EB] rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC]/60 p-4">
              {scopedCart.items.map((entry) => (
                <div key={entry.cartKey} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <DietaryBadge dietaryType={entry.dietaryType} compact />
                        <span className="text-sm font-bold text-[#111827]">
                          {entry.quantity} × {entry.itemName}
                          {entry.selectedVariant ? ` — ${entry.selectedVariant.name}` : ''}
                        </span>
                      </div>
                      {entry.selectedVariant &&
                        (entry.selectedVariant.size ||
                          entry.selectedVariant.flavour ||
                          entry.selectedVariant.portion) && (
                          <p className="text-xs font-medium text-[#475569]">
                            {[
                              entry.selectedVariant.size
                                ? `Size: ${entry.selectedVariant.size}`
                                : null,
                              entry.selectedVariant.flavour
                                ? `Flavour: ${entry.selectedVariant.flavour}`
                                : null,
                              entry.selectedVariant.portion
                                ? `Portion: ${entry.selectedVariant.portion}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      {entry.selectedAddons.length > 0 && (
                        <p className="text-xs text-[#64748B]">
                          {entry.selectedAddons
                            .map((g) => g.options.map((o) => o.optionName).join(', '))
                            .join(' · ')}
                        </p>
                      )}
                      {entry.specialInstructions && (
                        <p className="text-xs italic text-[#64748B]">
                          Note: &ldquo;{entry.specialInstructions}&rdquo;
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 text-sm font-bold text-[#111827]">
                      {currency} {(entry.unitPrice * entry.quantity).toFixed(2)}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Guest Information */}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                setSubmitError(null);
                placeOrderMutation.mutate();
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">
                    Your Name {ordering.requireCustomerInfo ? '*' : '(Optional)'}
                  </label>
                  <Input
                    placeholder="e.g. Priya"
                    required={ordering.requireCustomerInfo}
                    value={scopedCart.customerName}
                    onChange={(event) =>
                      setCheckoutDraft(contextKey, { customerName: event.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#111827]">
                    Mobile Number {ordering.requireCustomerInfo ? '*' : '(Optional)'}
                  </label>
                  <Input
                    placeholder="+91 98765 43210"
                    required={ordering.requireCustomerInfo}
                    value={scopedCart.customerPhone}
                    onChange={(event) =>
                      setCheckoutDraft(contextKey, { customerPhone: event.target.value })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#111827]">
                  Special Instructions for Kitchen (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  placeholder="e.g. Please serve all dishes together..."
                  value={scopedCart.orderInstructions}
                  onChange={(event) =>
                    setCheckoutDraft(contextKey, { orderInstructions: event.target.value })
                  }
                  className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#F97316] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Charges Breakdown */}
              <div className="space-y-1.5 rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs">
                <div className="flex justify-between text-[#64748B]">
                  <span>Subtotal</span>
                  <span className="font-semibold text-[#111827]">
                    {currency} {subtotal.toFixed(2)}
                  </span>
                </div>

                {taxRatePercent > 0 && (
                  <div className="flex justify-between text-[#64748B]">
                    <span>Estimated Tax ({taxRatePercent}%)</span>
                    <span>
                      {currency} {estimatedTax.toFixed(2)}
                    </span>
                  </div>
                )}

                {serviceChargePercent > 0 && (
                  <div className="flex justify-between text-[#64748B]">
                    <span>Estimated Service Charge ({serviceChargePercent}%)</span>
                    <span>
                      {currency} {estimatedService.toFixed(2)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-base font-extrabold text-[#111827]">
                  <span>
                    {taxRatePercent > 0 || serviceChargePercent > 0
                      ? 'Estimated Final Total'
                      : 'Total Payable'}
                  </span>
                  <span>
                    {currency} {estimatedTotal.toFixed(2)}
                  </span>
                </div>

                <p className="pt-1 text-[11px] text-[#64748B]">
                  {taxRatePercent > 0 || serviceChargePercent > 0
                    ? 'Estimated charges shown above. Final amounts are verified securely on submission.'
                    : 'Only menu subtotal shown; no additional restaurant tax or service charges configured.'}
                </p>
              </div>

              {submitError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
                  {submitError}
                </div>
              )}

              <Button
                type="submit"
                variant="orange"
                size="lg"
                disabled={Boolean(blockedReason) || placeOrderMutation.isPending}
                className="w-full text-base font-bold"
              >
                {placeOrderMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending Order to Kitchen...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Place Order · {currency} {estimatedTotal.toFixed(2)}
                  </>
                )}
              </Button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                Protected against duplicate orders · Verified at Table {table.tableNumber}
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
