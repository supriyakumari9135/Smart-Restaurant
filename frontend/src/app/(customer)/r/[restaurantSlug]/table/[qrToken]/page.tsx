'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Utensils,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/components/common/error-state';
import { LoadingState } from '@/components/common/loading-state';
import { SearchBar } from '@/components/common/search-bar';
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
import { CartDrawerPanel } from '@/features/customer-order/components/cart-drawer-panel';
import { FoodDetailSheet } from '@/features/customer-order/components/food-detail-sheet';
import { CustomerTableServicesBar } from '@/features/customer-order/components/table-services-panel';
import {
  BestsellerBadge,
  DietaryBadge,
  PreparationTimeBadge,
} from '@/features/menu/components/menu-badges';
import { extractApiErrorMessage } from '@/lib/api-client';
import { formatINR } from '@/lib/utils';
import { customerOrderService } from '@/services/customer-order.service';
import {
  buildCartContextKey,
  DEFAULT_EMPTY_CART,
  useCustomerCartStore,
} from '@/stores/customer-cart-store';
import { DietaryType, MenuPreviewPayload } from '@/types/phase4';
import { CustomerCartEntry, PublicMenuDetailResponse } from '@/types/phase5';

type PublicMenuItem = MenuPreviewPayload['items'][number];

export default function CustomerQrOrderingPage() {
  const params = useParams<{ restaurantSlug: string; qrToken: string }>();
  const router = useRouter();
  const restaurantSlug = decodeURIComponent(params?.restaurantSlug ?? '');
  const qrToken = decodeURIComponent(params?.qrToken ?? '');
  const contextKey = buildCartContextKey(restaurantSlug, qrToken);

  const [selectedCategoryId, setSelectedCategoryId] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [dietaryFilter, setDietaryFilter] = React.useState<'' | DietaryType>('');
  const [activeDish, setActiveDish] = React.useState<PublicMenuDetailResponse | null>(null);
  const [editingCartEntry, setEditingCartEntry] = React.useState<CustomerCartEntry | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = React.useState(false);

  const scopedCart = useCustomerCartStore(
    (state) => state.cartsByContext[contextKey] ?? DEFAULT_EMPTY_CART
  );
  const addItem = useCustomerCartStore((state) => state.addItem);
  const updateEntry = useCustomerCartStore((state) => state.updateEntry);
  const incrementItem = useCustomerCartStore((state) => state.incrementItem);
  const decrementItem = useCustomerCartStore((state) => state.decrementItem);
  const removeItem = useCustomerCartStore((state) => state.removeItem);
  const setCheckoutDraft = useCustomerCartStore((state) => state.setCheckoutDraft);
  const clearCart = useCustomerCartStore((state) => state.clearCart);

  const qrQuery = useQuery({
    queryKey: ['public-qr-ordering-context', restaurantSlug, qrToken],
    queryFn: () => customerOrderService.resolveQrOrderingContext(restaurantSlug, qrToken),
    enabled: Boolean(restaurantSlug && qrToken),
    retry: false,
  });

  const menuQuery = useQuery({
    queryKey: ['public-customer-menu', restaurantSlug],
    queryFn: () => customerOrderService.getPublicMenu(restaurantSlug, { limit: 100 }),
    enabled: Boolean(qrQuery.data?.ordering.menuPublished),
    retry: false,
  });

  const menuItems = React.useMemo(() => menuQuery.data?.items ?? [], [menuQuery.data]);
  const categories = React.useMemo(() => menuQuery.data?.categories ?? [], [menuQuery.data]);

  const filteredItems = React.useMemo(() => {
    return menuItems.filter((item) => {
      if (selectedCategoryId && item.categoryId !== selectedCategoryId) return false;
      if (dietaryFilter && item.dietaryType !== dietaryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.name} ${item.shortDescription ?? ''} ${item.description ?? ''} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dietaryFilter, menuItems, search, selectedCategoryId]);

  const openDishCustomization = (item: PublicMenuItem, existingEntry?: CustomerCartEntry) => {
    setEditingCartEntry(existingEntry ?? null);
    setActiveDish(item);
  };

  const handleEditCartEntry = (entry: CustomerCartEntry) => {
    const matchedMenuItem = menuItems.find((m) => m.id === entry.menuItemId);
    if (!matchedMenuItem) return;
    setMobileCartOpen(false);
    openDishCustomization(matchedMenuItem, entry);
  };

  if (qrQuery.isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <LoadingState label="Verifying your table QR and loading restaurant..." />
        </div>
      </main>
    );
  }

  if (qrQuery.isError || !qrQuery.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to Open Table Menu"
            message={
              extractApiErrorMessage(qrQuery.error) ||
              'This QR code is invalid, rotated, disabled, or belongs to a different restaurant.'
            }
          />
        </div>
      </main>
    );
  }

  const { restaurant, table, session, ordering } = qrQuery.data;
  const currency = restaurant.currency || 'INR';
  const totalCartItems = scopedCart.items.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartSubtotal = scopedCart.items.reduce(
    (sum, entry) => sum + entry.unitPrice * entry.quantity,
    0
  );

  let checkoutDisabledReason: string | undefined;
  if (!session.isValid) {
    checkoutDisabledReason =
      session.status === 'EXPIRED'
        ? 'Your table dining session has expired. Ask a waiter to reopen your table.'
        : 'No active dining session on this table yet. Ask a staff member to check in your table.';
  } else if (ordering.restaurantStatus !== 'OPEN') {
    checkoutDisabledReason = 'This restaurant is currently closed for ordering.';
  } else if (ordering.ordersPaused) {
    checkoutDisabledReason =
      ordering.pauseReason || 'Kitchen orders are temporarily paused right now.';
  } else if (!ordering.dineInEnabled || !ordering.qrOrderingReady) {
    checkoutDisabledReason = 'QR dine-in ordering is currently paused by the restaurant.';
  }

  const scrollToMenu = () => {
    document.getElementById('customer-menu-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  const navigateCheckout = () => {
    setMobileCartOpen(false);
    router.push(
      `/r/${encodeURIComponent(restaurantSlug)}/table/${encodeURIComponent(qrToken)}/checkout`
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-28 text-[#111827] lg:pb-12">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            {restaurant.logo ? (
              <Image
                src={restaurant.logo}
                alt={restaurant.displayName}
                width={40}
                height={40}
                unoptimized
                className="h-10 w-10 shrink-0 rounded-xl border border-[#E5E7EB] bg-white object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#F97316]">
                <Utensils className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-extrabold text-[#111827] sm:text-base">
                  {restaurant.displayName}
                </span>
                <Badge
                  variant={ordering.restaurantStatus === 'OPEN' ? 'green' : 'red'}
                  className="hidden sm:inline-flex"
                >
                  {ordering.restaurantStatus}
                </Badge>
              </div>
              <p className="text-xs text-[#64748B]">
                Table <strong className="text-[#111827]">{table.tableNumber}</strong> · {table.floor}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="orange"
            size="sm"
            onClick={() => setMobileCartOpen(true)}
            className="lg:hidden"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>Cart ({totalCartItems})</span>
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-5 sm:px-6">
        {/* Screen 1 — QR Welcome Banner */}
        <Card className="overflow-hidden rounded-[26px] border-[#E5E7EB] bg-white shadow-[0_18px_45px_-15px_rgba(15,23,42,0.12)]">
          <div className="relative overflow-hidden bg-gradient-to-r from-[#3B4BF5] via-[#6366F1] to-[#8B5CF6] px-5 pb-9 pt-5 text-white sm:px-7 sm:pt-6">
            {restaurant.coverImage && (
              <Image
                src={restaurant.coverImage}
                alt={restaurant.displayName}
                fill
                unoptimized
                className="object-cover opacity-20"
              />
            )}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                {restaurant.logo ? (
                  <Image
                    src={restaurant.logo}
                    alt={restaurant.displayName}
                    width={48}
                    height={48}
                    unoptimized
                    className="h-12 w-12 shrink-0 rounded-2xl border-2 border-white/40 bg-white object-cover p-0.5 shadow-sm"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/25 bg-white/20 backdrop-blur-xs">
                    <Utensils className="h-6 w-6 text-white" />
                  </div>
                )}
                <div>
                  <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                    {restaurant.displayName}
                  </h1>
                  <p className="text-xs font-medium text-white/90">
                    {restaurant.restaurantType} · Table {table.tableNumber}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={ordering.restaurantStatus === 'OPEN' ? 'green' : 'red'}>
                  <Store className="h-3 w-3" />
                  {ordering.restaurantStatus}
                </Badge>
                <Badge variant="orange">
                  <Clock className="h-3 w-3" />
                  ~{ordering.estimatedPreparationTime} min prep
                </Badge>
              </div>
            </div>

            <svg
              viewBox="0 0 600 48"
              preserveAspectRatio="none"
              className="pointer-events-none absolute bottom-0 left-0 h-7 w-full"
              aria-hidden="true"
            >
              <path
                d="M0,28 C160,-6 410,48 600,14 L600,48 L0,48 Z"
                fill="#FF7A18"
                opacity="0.95"
              />
              <path
                d="M0,34 C170,2 420,52 600,20 L600,48 L0,48 Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>

          <div className="space-y-4 px-5 pb-6 pt-3 sm:px-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#111827] sm:text-xl">
                  Welcome to Table {table.tableNumber} 👋
                </h2>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#64748B]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#EC4899]" />
                  <span>
                    {restaurant.description
                      ? restaurant.description
                      : `${restaurant.address.street}, ${restaurant.address.city}`}
                  </span>
                </p>
              </div>

              <Button
                type="button"
                variant="orange"
                className="rounded-full px-6 shadow-md shadow-orange-500/25"
                onClick={scrollToMenu}
              >
                Browse Menu &amp; Order
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div id="table-services" className="border-t border-[#F1F5F9] pt-3">
              <CustomerTableServicesBar
                restaurantSlug={restaurantSlug}
                qrToken={qrToken}
                tableNumber={table.tableNumber}
                sessionActive={session.isValid}
                currency={currency}
              />
            </div>
          </div>
        </Card>

        {/* Active Order Tracking Shortcut */}
        {scopedCart.lastOrderAccessToken && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <p className="font-bold text-emerald-950">
                  Your order {scopedCart.lastOrderNumber ? `(${scopedCart.lastOrderNumber})` : ''} is active!
                </p>
                <p className="text-emerald-800">
                  Track live kitchen progress and rate your dishes once served.
                </p>
              </div>
            </div>
            <Link
              href={`/r/${encodeURIComponent(restaurantSlug)}/order/${encodeURIComponent(
                scopedCart.lastOrderAccessToken
              )}?tableQr=${encodeURIComponent(qrToken)}`}
            >
              <Button type="button" size="sm" variant="orange" className="rounded-full">
                Track Live Order
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        )}

        {/* Session / Availability Alerts (Screen 8 Error States) */}
        {checkoutDisabledReason && (
          <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-xs font-medium text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
            <div>
              <p className="font-bold">Ordering Temporarily Unavailable</p>
              <p className="mt-0.5 text-amber-900">{checkoutDisabledReason}</p>
            </div>
          </div>
        )}

        {/* Main Menu + Desktop Cart Layout */}
        <div id="customer-menu-catalog" className="grid gap-6 lg:grid-cols-3 lg:items-start">
          {/* Left 2 Columns: Category Navigation + Food Catalog */}
          <div className="space-y-5 lg:col-span-2">
            {!ordering.menuPublished ? (
              <Card className="p-8 text-center">
                <p className="text-sm font-semibold text-[#111827]">
                  Our digital menu is currently being updated.
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Please check back shortly or ask your waiter for assistance.
                </p>
              </Card>
            ) : menuQuery.isLoading ? (
              <LoadingState label="Loading digital menu..." />
            ) : menuQuery.isError ? (
              <ErrorState
                title="Unable to Load Menu"
                message={extractApiErrorMessage(menuQuery.error)}
                onRetry={() => void menuQuery.refetch()}
              />
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex-1">
                      <SearchBar
                        value={search}
                        onChange={setSearch}
                        placeholder="Search dishes, pizzas, drinks..."
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {(['', 'VEG', 'NON_VEG', 'EGG'] as const).map((diet) => (
                        <Button
                          key={diet || 'ALL'}
                          size="sm"
                          variant={dietaryFilter === diet ? 'orange' : 'outline'}
                          onClick={() => setDietaryFilter(diet)}
                        >
                          {diet === ''
                            ? 'All'
                            : diet === 'VEG'
                              ? 'Veg'
                              : diet === 'NON_VEG'
                                ? 'Non-Veg'
                                : 'Egg'}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {/* Horizontally Scrollable Category Tabs */}
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    <Button
                      size="sm"
                      variant={selectedCategoryId === '' ? 'default' : 'outline'}
                      onClick={() => setSelectedCategoryId('')}
                    >
                      All ({menuItems.length})
                    </Button>
                    {categories.map((cat) => (
                      <Button
                        key={cat.id}
                        size="sm"
                        variant={selectedCategoryId === cat.id ? 'default' : 'outline'}
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className="shrink-0"
                      >
                        {cat.name}
                      </Button>
                    ))}
                  </div>
                </div>

                {filteredItems.length === 0 ? (
                  <Card className="p-8 text-center">
                    <p className="text-sm font-semibold text-[#111827]">
                      No dishes available in this filter.
                    </p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Try clearing your search or choosing another category.
                    </p>
                  </Card>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {filteredItems.map((item) => {
                      const soldOut = !item.isAvailable;
                      const hasVariants = (item.variants?.length ?? 0) > 0;
                      const availableVariants = (item.variants ?? []).filter((v) => v.isAvailable);
                      const variantPrices = (availableVariants.length > 0 ? availableVariants : item.variants ?? []).map((v) => v.price);
                      const displayPrice =
                        variantPrices.length > 0 ? Math.min(...variantPrices) : item.price;
                      const simpleCartEntry =
                        !hasVariants && item.addonGroups.length === 0
                          ? scopedCart.items.find(
                              (e) =>
                                e.menuItemId === item.id &&
                                e.selectedAddons.length === 0 &&
                                !e.specialInstructions
                            )
                          : undefined;
                      const totalQtyInCart = scopedCart.items
                        .filter((e) => e.menuItemId === item.id)
                        .reduce((sum, e) => sum + e.quantity, 0);

                      return (
                        <Card
                          key={item.id}
                          className={`card-surface-hover flex flex-col justify-between overflow-hidden rounded-2xl border-[#E5E7EB] bg-white ${
                            soldOut ? 'opacity-80' : ''
                          }`}
                        >
                          <div
                            onClick={() => openDishCustomization(item)}
                            className="cursor-pointer"
                          >
                            <div className="relative aspect-square w-full bg-white">
                              {item.primaryImage ? (
                                <Image
                                  src={item.primaryImage}
                                  alt={item.name}
                                  fill
                                  unoptimized
                                  className={`object-contain ${soldOut ? 'grayscale-[55%]' : ''}`}
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center bg-[#F8FAFC] text-[#94A3B8]">
                                  <Utensils className="h-9 w-9" />
                                </div>
                              )}

                              <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                                <DietaryBadge dietaryType={item.dietaryType} />
                                {item.isBestseller && <BestsellerBadge />}
                              </div>

                              {(item.ratingCount ?? 0) > 0 && (
                                <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-[#111827] shadow-xs">
                                  <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                                  <span>{(item.averageRating ?? 0).toFixed(1)}</span>
                                  <span className="font-medium text-[#64748B]">
                                    ({item.ratingCount})
                                  </span>
                                </div>
                              )}

                              {soldOut && (
                                <div className="absolute inset-0 flex items-center justify-center bg-[#111827]/50">
                                  <Badge variant="red" className="px-3 py-1 text-xs">
                                    Sold Out
                                  </Badge>
                                </div>
                              )}
                            </div>

                            <CardContent className="space-y-1.5 p-4">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#F97316]">
                                    {item.categoryName}
                                    {item.subcategory ? ` · ${item.subcategory}` : ''}
                                  </p>
                                  <h3 className="text-base font-bold text-[#111827]">
                                    {item.name}
                                  </h3>
                                </div>
                                <div className="text-right">
                                  <p className="text-base font-extrabold text-[#111827]">
                                    {hasVariants ? `From ${formatINR(displayPrice)}` : formatINR(item.price)}
                                  </p>
                                  {item.compareAtPrice && item.compareAtPrice > item.price && !hasVariants && (
                                    <p className="text-xs text-[#94A3B8] line-through">
                                      {formatINR(item.compareAtPrice)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {item.shortDescription && (
                                <p className="line-clamp-2 text-xs text-[#64748B]">
                                  {item.shortDescription}
                                </p>
                              )}

                              {hasVariants && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  {(item.variants ?? []).slice(0, 4).map((variant) => (
                                    <span
                                      key={variant.id}
                                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                        variant.isAvailable
                                          ? 'border-[#E5E7EB] bg-[#F8FAFC] text-[#334155]'
                                          : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#94A3B8] line-through'
                                      }`}
                                    >
                                      {variant.name} · {formatINR(variant.price)}
                                    </span>
                                  ))}
                                  {(item.variants?.length ?? 0) > 4 && (
                                    <span className="inline-flex items-center rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
                                      +{(item.variants?.length ?? 0) - 4} more
                                    </span>
                                  )}
                                </div>
                              )}
                            </CardContent>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F8FAFC]/60 px-4 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <PreparationTimeBadge minutes={item.preparationTime} />
                              {(hasVariants || item.addonGroups.length > 0) && (
                                <Badge variant="neutral">
                                  <Sparkles className="h-3 w-3 text-[#F97316]" />
                                  {hasVariants
                                    ? `${item.variants?.length} Options`
                                    : 'Customizable'}
                                </Badge>
                              )}
                            </div>

                            {soldOut ? (
                              <Badge variant="red">Sold Out</Badge>
                            ) : simpleCartEntry ? (
                              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white px-1.5 py-1 shadow-2xs">
                                <button
                                  type="button"
                                  onClick={() => decrementItem(contextKey, simpleCartEntry.cartKey)}
                                  aria-label={`Decrease ${item.name}`}
                                  className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-50 text-[#EA580C] hover:bg-orange-100"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="min-w-4 text-center text-xs font-extrabold text-[#111827]">
                                  {simpleCartEntry.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => incrementItem(contextKey, simpleCartEntry.cartKey)}
                                  aria-label={`Increase ${item.name}`}
                                  className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EA580C] text-white hover:bg-[#DC4E07]"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="orange"
                                className="rounded-full px-4"
                                disabled={!ordering.canPlaceOrder}
                                onClick={() => {
                                  if (hasVariants || item.addonGroups.length > 0) {
                                    openDishCustomization(item);
                                  } else {
                                    addItem(contextKey, {
                                      menuItemId: item.id,
                                      itemName: item.name,
                                      itemImage: item.primaryImage,
                                      dietaryType: item.dietaryType,
                                      itemType: item.itemType,
                                      basePrice: item.price,
                                      quantity: 1,
                                      selectedAddons: [],
                                    });
                                  }
                                }}
                              >
                                <Plus className="h-3.5 w-3.5" />
                                {hasVariants || item.addonGroups.length > 0
                                  ? totalQtyInCart > 0
                                    ? `Customize (${totalQtyInCart})`
                                    : hasVariants
                                      ? 'Select'
                                      : 'Customize'
                                  : 'Add'}
                              </Button>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Desktop Persistent Cart Sidebar */}
          <div className="hidden lg:sticky lg:top-20 lg:block">
            <CartDrawerPanel
              items={scopedCart.items}
              currency={currency}
              taxRatePercent={ordering.taxRatePercent}
              serviceChargePercent={ordering.serviceChargePercent}
              canCheckout={ordering.canPlaceOrder && scopedCart.items.length > 0}
              checkoutDisabledReason={checkoutDisabledReason}
              orderInstructions={scopedCart.orderInstructions}
              onOrderInstructionsChange={(value) =>
                setCheckoutDraft(contextKey, { orderInstructions: value })
              }
              onIncrement={(key) => incrementItem(contextKey, key)}
              onDecrement={(key) => decrementItem(contextKey, key)}
              onRemove={(key) => removeItem(contextKey, key)}
              onEditEntry={handleEditCartEntry}
              onClearCart={() => clearCart(contextKey)}
              onProceedCheckout={navigateCheckout}
            />
          </div>
        </div>
      </div>

      {/* Mobile Sticky Bottom Cart CTA */}
      {totalCartItems > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white px-4 py-3 shadow-lg lg:hidden">
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#64748B]">
                {totalCartItems} {totalCartItems === 1 ? 'item' : 'items'} in cart
              </p>
              <p className="text-base font-extrabold text-[#111827]">
                {currency} {cartSubtotal.toFixed(2)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setMobileCartOpen(true)}>
                View Cart
              </Button>
              <Button
                type="button"
                variant="orange"
                disabled={!ordering.canPlaceOrder}
                onClick={navigateCheckout}
              >
                Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Cart Sheet Dialog */}
      <Dialog open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md lg:hidden">
          <DialogHeader>
            <DialogTitle>Your Order Cart</DialogTitle>
            <DialogDescription>
              Table {table.tableNumber} · {restaurant.displayName}
            </DialogDescription>
          </DialogHeader>
          <CartDrawerPanel
            items={scopedCart.items}
            currency={currency}
            taxRatePercent={ordering.taxRatePercent}
            serviceChargePercent={ordering.serviceChargePercent}
            canCheckout={ordering.canPlaceOrder && scopedCart.items.length > 0}
            checkoutDisabledReason={checkoutDisabledReason}
            orderInstructions={scopedCart.orderInstructions}
            onOrderInstructionsChange={(value) =>
              setCheckoutDraft(contextKey, { orderInstructions: value })
            }
            onIncrement={(key) => incrementItem(contextKey, key)}
            onDecrement={(key) => decrementItem(contextKey, key)}
            onRemove={(key) => removeItem(contextKey, key)}
            onEditEntry={handleEditCartEntry}
            onClearCart={() => clearCart(contextKey)}
            onProceedCheckout={navigateCheckout}
          />
        </DialogContent>
      </Dialog>

      {/* Food Details & Customization Modal / Bottom Sheet */}
      <FoodDetailSheet
        open={Boolean(activeDish)}
        item={activeDish}
        currency={currency}
        canOrder={ordering.canPlaceOrder}
        editingCartEntry={editingCartEntry}
        onOpenChange={(open) => {
          if (!open) {
            setActiveDish(null);
            setEditingCartEntry(null);
          }
        }}
        onSubmit={({ selectedVariant, selectedAddons, quantity, specialInstructions }) => {
          if (!activeDish) return;
          const payload = {
            menuItemId: activeDish.id,
            itemName: activeDish.name,
            itemImage: activeDish.primaryImage,
            dietaryType: activeDish.dietaryType,
            itemType: activeDish.itemType,
            basePrice: activeDish.price,
            selectedVariant,
            quantity,
            selectedAddons,
            specialInstructions,
          };
          if (editingCartEntry) {
            updateEntry(contextKey, editingCartEntry.cartKey, payload);
          } else {
            addItem(contextKey, payload);
          }
        }}
      />
    </div>
  );
}
