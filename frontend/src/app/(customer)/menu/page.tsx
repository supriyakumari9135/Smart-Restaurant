'use client';

import { ArrowRight, Leaf, ShoppingBag, Sparkles, Trash2 } from 'lucide-react';
import * as React from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { SearchBar } from '@/components/common/search-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FoodCard } from '@/features/menu/components/food-card';
import {
  MENU_CATEGORIES_PREVIEW,
  MENU_ITEMS_PREVIEW,
} from '@/features/menu/mock-data';
import { cn, formatCurrency } from '@/lib/utils';
import { useCartPreviewStore } from '@/stores/cart-preview-store';

export default function CustomerMenuPage() {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState('all');
  const [vegOnly, setVegOnly] = React.useState(false);
  const [cartDialogOpen, setCartDialogOpen] = React.useState(false);

  const { items: cartItems, addItem, decrementItem, clearCart } = useCartPreviewStore();

  const filteredItems = React.useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return MENU_ITEMS_PREVIEW.filter((item) => {
      const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
      const matchesVeg = !vegOnly || item.dietary === 'veg' || item.dietary === 'vegan';
      const matchesQuery =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);
      return matchesCategory && matchesVeg && matchesQuery;
    });
  }, [searchQuery, selectedCategory, vegOnly]);

  const totalCount = cartItems.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotal = cartItems.reduce(
    (sum, entry) => sum + entry.item.price * entry.quantity,
    0
  );

  const getItemQuantity = (itemId: string) =>
    cartItems.find((entry) => entry.item.id === itemId)?.quantity ?? 0;

  return (
    <div className="space-y-6">
      {/* Restaurant Hero Banner */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="purple">
                <Sparkles className="h-3 w-3" />
                QR Menu Preview
              </Badge>
              <Badge variant="green">Freshly Prepared</Badge>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
              Explore Today&apos;s Menu
            </h1>
            <p className="text-sm text-[#64748B]">
              Tap dishes to preview interactive cart state for Table T-04.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setVegOnly((prev) => !prev)}
            className={cn(
              'inline-flex h-10 items-center justify-center gap-2 self-start rounded-xl border px-3.5 text-xs font-semibold transition-colors sm:self-auto',
              vegOnly
                ? 'border-[#10B981] bg-emerald-50 text-[#10B981]'
                : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#64748B] hover:text-[#111827]'
            )}
          >
            <Leaf className="h-4 w-4" />
            Veg / Vegan Only
          </button>
        </div>

        <div className="mt-4">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search burgers, wood-fired pizza, pasta, mocktails..."
          />
        </div>
      </section>

      {/* Colorful Pastel Category Tiles (Inspired by Reference Aesthetic) */}
      <section aria-label="Food Categories">
        <div className="flex gap-3 overflow-x-auto pb-2">
          {MENU_CATEGORIES_PREVIEW.map((category) => {
            const isSelected = selectedCategory === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => setSelectedCategory(category.id)}
                className={cn(
                  'flex min-w-[92px] shrink-0 flex-col items-center gap-2 rounded-2xl border p-3 transition-all',
                  isSelected
                    ? 'border-[#2563EB] bg-white shadow-sm ring-2 ring-[#2563EB]/15'
                    : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                )}
              >
                <span
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-xl text-xl',
                    category.tileBg
                  )}
                >
                  {category.emoji}
                </span>
                <span
                  className={cn(
                    'text-xs font-semibold',
                    isSelected ? 'text-[#2563EB]' : 'text-[#111827]'
                  )}
                >
                  {category.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Dish Cards Grid */}
      <section aria-label="Menu Items">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#111827]">
            {selectedCategory === 'all' ? 'Popular & Chef Specials' : selectedCategory}
          </h2>
          <span className="text-xs font-medium text-[#64748B]">
            {filteredItems.length} {filteredItems.length === 1 ? 'dish' : 'dishes'}
          </span>
        </div>

        {filteredItems.length === 0 ? (
          <EmptyState
            title="No matching dishes"
            description="Try clearing your search or turning off the Veg-only filter."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setVegOnly(false);
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => (
              <FoodCard
                key={item.id}
                item={item}
                quantity={getItemQuantity(item.id)}
                onAdd={addItem}
                onDecrement={decrementItem}
              />
            ))}
          </div>
        )}
      </section>

      {/* Sticky Bottom Cart Summary Bar */}
      <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-3xl px-4">
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white/95 p-3.5 shadow-[0_12px_32px_-8px_rgba(17,24,39,0.18)] backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 text-[#8B5CF6]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#111827]">
                {totalCount === 0
                  ? 'Your table tray is empty'
                  : `${totalCount} ${totalCount === 1 ? 'item' : 'items'} selected`}
              </p>
              <p className="text-xs text-[#64748B]">
                {totalCount === 0
                  ? 'Tap "+ Add" on any dish above'
                  : `Subtotal ${formatCurrency(subtotal)} • Table T-04`}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="purple"
            disabled={totalCount === 0}
            onClick={() => setCartDialogOpen(true)}
            className="shrink-0"
          >
            View Cart
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Cart Summary Modal */}
      <Dialog open={cartDialogOpen} onOpenChange={setCartDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Table T-04 Tray Summary</DialogTitle>
            <DialogDescription>
              Interactive UI preview powered by Zustand. Live order submission connects in Phase 2.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-72 space-y-2.5 overflow-y-auto py-1">
            {cartItems.map(({ item, quantity }) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#111827]">{item.name}</p>
                  <p className="text-xs text-[#64748B]">
                    {quantity} × {formatCurrency(item.price)}
                  </p>
                </div>
                <span className="text-sm font-bold text-[#111827]">
                  {formatCurrency(item.price * quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-3 text-sm font-bold text-[#111827]">
            <span>Estimated Subtotal</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                clearCart();
                setCartDialogOpen(false);
              }}
            >
              <Trash2 className="h-4 w-4" />
              Clear Tray
            </Button>
            <Button type="button" variant="emerald" onClick={() => setCartDialogOpen(false)}>
              Done Reviewing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
