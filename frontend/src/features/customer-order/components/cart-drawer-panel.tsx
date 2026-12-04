'use client';

import { ArrowRight, Edit3, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { DietaryBadge } from '@/features/menu/components/menu-badges';
import { CustomerCartEntry } from '@/types/phase5';

interface CartDrawerPanelProps {
  items: CustomerCartEntry[];
  currency: string;
  taxRatePercent: number;
  serviceChargePercent: number;
  canCheckout: boolean;
  checkoutDisabledReason?: string;
  orderInstructions?: string;
  onOrderInstructionsChange?: (value: string) => void;
  onIncrement: (cartKey: string) => void;
  onDecrement: (cartKey: string) => void;
  onRemove: (cartKey: string) => void;
  onEditEntry: (entry: CustomerCartEntry) => void;
  onClearCart: () => void;
  onProceedCheckout: () => void;
}

export function CartDrawerPanel({
  items,
  currency,
  taxRatePercent,
  serviceChargePercent,
  canCheckout,
  checkoutDisabledReason,
  orderInstructions = '',
  onOrderInstructionsChange,
  onIncrement,
  onDecrement,
  onRemove,
  onEditEntry,
  onClearCart,
  onProceedCheckout,
}: CartDrawerPanelProps) {
  const totalCount = items.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotal = items.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0);
  const estimatedTax = taxRatePercent > 0 ? (subtotal * taxRatePercent) / 100 : 0;
  const estimatedService = serviceChargePercent > 0 ? (subtotal * serviceChargePercent) / 100 : 0;
  const estimatedTotal = subtotal + estimatedTax + estimatedService;

  return (
    <Card className="border-[#E5E7EB] bg-white shadow-sm">
      <CardHeader className="border-b border-[#E5E7EB] pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShoppingBag className="h-4 w-4 text-[#F97316]" />
            Your Table Cart
          </CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="orange">{totalCount} items</Badge>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearCart}
                className="text-xs font-medium text-[#64748B] hover:text-[#EF4444]"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 p-4">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] px-4 py-8 text-center">
            <ShoppingBag className="mx-auto mb-2 h-7 w-7 text-[#94A3B8]" />
            <p className="text-sm font-semibold text-[#111827]">Your cart is empty</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Tap + Add on dishes from the menu to start your dine-in order.
            </p>
          </div>
        ) : (
          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {items.map((entry) => {
              const lineTotal = entry.unitPrice * entry.quantity;
              return (
                <div
                  key={entry.cartKey}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <DietaryBadge dietaryType={entry.dietaryType} compact />
                        <span className="text-sm font-bold text-[#111827]">
                          {entry.itemName}
                          {entry.selectedVariant ? ` – ${entry.selectedVariant.name}` : ''}
                        </span>
                      </div>

                      {entry.selectedVariant && (
                        <p className="pl-1 text-[11px] font-medium text-[#EA580C]">
                          {[
                            entry.selectedVariant.size && `Size: ${entry.selectedVariant.size}`,
                            entry.selectedVariant.flavour &&
                              `Flavour: ${entry.selectedVariant.flavour}`,
                            entry.selectedVariant.portion &&
                              `Portion: ${entry.selectedVariant.portion}`,
                          ]
                            .filter(Boolean)
                            .join(' · ') || `Variant: ${entry.selectedVariant.name}`}
                        </p>
                      )}

                      {entry.selectedAddons.length > 0 && (
                        <div className="space-y-0.5 pl-1 text-[11px] text-[#64748B]">
                          {entry.selectedAddons.map((group) => (
                            <p key={group.addonGroupId}>
                              <span className="font-medium text-[#111827]">
                                {group.groupName}:
                              </span>{' '}
                              {group.options
                                .map((o) =>
                                  o.optionPrice > 0
                                    ? `${o.optionName} (+${currency} ${o.optionPrice.toFixed(2)})`
                                    : o.optionName
                                )
                                .join(', ')}
                            </p>
                          ))}
                        </div>
                      )}

                      {entry.specialInstructions && (
                        <p className="text-[11px] italic text-[#64748B]">
                          Note: &ldquo;{entry.specialInstructions}&rdquo;
                        </p>
                      )}
                    </div>

                    <p className="shrink-0 text-sm font-extrabold text-[#111827]">
                      {currency} {lineTotal.toFixed(2)}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditEntry(entry)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#111827]"
                      >
                        <Edit3 className="h-3 w-3" />
                        Customize
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemove(entry.cartKey)}
                        aria-label={`Remove ${entry.itemName}`}
                        className="rounded-lg p-1 text-[#94A3B8] hover:bg-red-50 hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-1.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => onDecrement(entry.cartKey)}
                        aria-label="Decrease quantity"
                        className="flex h-6 w-6 items-center justify-center rounded text-[#111827] hover:bg-[#F8FAFC]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-[#111827]">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onIncrement(entry.cartKey)}
                        aria-label="Increase quantity"
                        className="flex h-6 w-6 items-center justify-center rounded text-[#111827] hover:bg-[#F8FAFC]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {items.length > 0 && (
        <CardFooter className="flex-col items-stretch gap-3 border-t border-[#E5E7EB] bg-[#F8FAFC]/60 p-4">
          <div className="space-y-1.5 text-xs">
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
                <span>Estimated Service ({serviceChargePercent}%)</span>
                <span>
                  {currency} {estimatedService.toFixed(2)}
                </span>
              </div>
            )}

            <div className="flex justify-between border-t border-[#E5E7EB] pt-2 text-sm font-extrabold text-[#111827]">
              <span>
                {taxRatePercent > 0 || serviceChargePercent > 0
                  ? 'Estimated Total'
                  : 'Order Subtotal'}
              </span>
              <span>
                {currency} {estimatedTotal.toFixed(2)}
              </span>
            </div>
          </div>

          {onOrderInstructionsChange && (
            <div className="space-y-1">
              <label
                htmlFor="cart-order-instructions"
                className="text-[11px] font-semibold text-[#111827]"
              >
                Special Request / Remarks for Kitchen
              </label>
              <textarea
                id="cart-order-instructions"
                rows={2}
                maxLength={500}
                value={orderInstructions}
                onChange={(e) => onOrderInstructionsChange(e.target.value)}
                placeholder="e.g. extra cheese, no onion, less spicy..."
                className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#94A3B8] focus:border-[#F97316] focus:outline-none"
              />
            </div>
          )}

          {!canCheckout && checkoutDisabledReason && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
              {checkoutDisabledReason}
            </p>
          )}

          <Button
            type="button"
            variant="orange"
            size="lg"
            disabled={!canCheckout}
            onClick={onProceedCheckout}
            className="w-full"
          >
            Review & Checkout
            <ArrowRight className="h-4 w-4" />
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
