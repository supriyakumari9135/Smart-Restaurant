'use client';

import { AlertCircle, CheckCircle2, Clock, Sparkles, Utensils } from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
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
import { AddonSelectorPreview } from '@/features/menu/components/addon-components';
import {
  AvailabilityBadge,
  BestsellerBadge,
  DietaryBadge,
  PreparationTimeBadge,
} from '@/features/menu/components/menu-badges';
import { MenuSearchBar } from '@/features/menu/components/menu-statistics-card';
import { DietaryType, MenuPreviewPayload } from '@/types/phase4';

type PreviewItem = MenuPreviewPayload['items'][number];

export function MenuPreview({
  menu,
  readOnlyLabel = 'Read-Only Digital Menu Preview',
}: {
  menu: MenuPreviewPayload;
  readOnlyLabel?: string;
}) {
  const [selectedCategory, setSelectedCategory] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [dietaryFilter, setDietaryFilter] = React.useState<'' | DietaryType>('');
  const [activeItem, setActiveItem] = React.useState<PreviewItem | null>(null);

  const filteredItems = React.useMemo(() => {
    return menu.items.filter((item) => {
      if (selectedCategory && item.categoryId !== selectedCategory) return false;
      if (dietaryFilter && item.dietaryType !== dietaryFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.name} ${item.shortDescription ?? ''} ${item.description ?? ''} ${item.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dietaryFilter, menu.items, search, selectedCategory]);

  const { restaurant, availability, categories } = menu;
  const primaryColor = restaurant.branding.primaryColor || '#2563EB';
  const secondaryColor = restaurant.branding.secondaryColor || '#8B5CF6';

  return (
    <div className="space-y-6">
      {/* Restaurant Hero Banner */}
      <Card className="overflow-hidden border-[#E5E7EB]">
        <div
          className="relative h-44 w-full sm:h-52"
          style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}
        >
          {restaurant.coverImage && (
            <Image
              src={restaurant.coverImage}
              alt={restaurant.displayName}
              fill
              unoptimized
              className="object-cover opacity-40"
            />
          )}
          <div className="relative z-10 flex h-full flex-col justify-between p-5 text-white sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="neutral" className="bg-white/95 text-[#111827]">
                {readOnlyLabel}
              </Badge>
              <div className="flex flex-wrap gap-2">
                <Badge variant={availability.restaurantStatus === 'OPEN' ? 'green' : 'red'}>
                  {availability.restaurantStatus}
                </Badge>
                {availability.busyMode && (
                  <Badge variant="orange">
                    Busy · ~{availability.estimatedPreparationTime} min
                  </Badge>
                )}
              </div>
            </div>

            <div className="flex items-end gap-4">
              {restaurant.logo ? (
                <Image
                  src={restaurant.logo}
                  alt={restaurant.displayName}
                  width={60}
                  height={60}
                  unoptimized
                  className="h-14 w-14 rounded-2xl border-2 border-white/80 bg-white object-cover p-0.5 shadow-md sm:h-16 sm:w-16"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-xs">
                  <Utensils className="h-7 w-7 text-white" />
                </div>
              )}
              <div>
                <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                  {restaurant.displayName}
                </h2>
                <p className="text-xs font-medium text-white/90">
                  {restaurant.restaurantType} · Avg prep {availability.estimatedPreparationTime} min ·{' '}
                  {availability.dineInEnabled ? 'Dine-In Available' : 'Dine-In Paused'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {(availability.ordersPaused || availability.restaurantStatus === 'CLOSED') && (
          <div className="flex items-center gap-2 border-t border-amber-200 bg-amber-50 px-5 py-3 text-xs font-medium text-amber-900">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#F97316]" />
            <span>
              {availability.restaurantStatus === 'CLOSED'
                ? 'This restaurant is currently closed for ordering.'
                : availability.pauseReason ||
                  'Orders are temporarily paused while our kitchen catches up.'}
            </span>
          </div>
        )}
      </Card>

      {/* Search & Category Tabs */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <MenuSearchBar value={search} onChange={setSearch} />
          </div>
          <div className="flex items-center gap-2">
            {(['', 'VEG', 'NON_VEG', 'EGG'] as const).map((diet) => (
              <Button
                key={diet || 'ALL'}
                size="sm"
                variant={dietaryFilter === diet ? 'default' : 'outline'}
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

        <div className="flex gap-2 overflow-x-auto pb-1">
          <Button
            size="sm"
            variant={selectedCategory === '' ? 'purple' : 'outline'}
            onClick={() => setSelectedCategory('')}
          >
            All Categories ({menu.items.length})
          </Button>
          {categories.map((cat) => (
            <Button
              key={cat.id}
              size="sm"
              variant={selectedCategory === cat.id ? 'purple' : 'outline'}
              onClick={() => setSelectedCategory(cat.id)}
            >
              {cat.name}
            </Button>
          ))}
        </div>
      </div>

      {/* Customer Dish Grid */}
      {filteredItems.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-[#64748B]">
            No menu items match the selected filters.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => {
            const soldOut = !item.isAvailable;
            return (
              <Card
                key={item.id}
                onClick={() => setActiveItem(item)}
                className={`card-surface-hover cursor-pointer overflow-hidden border-[#E5E7EB] ${
                  soldOut ? 'opacity-80' : ''
                }`}
              >
                <div className="relative aspect-square w-full bg-white">
                  {item.primaryImage ? (
                    <Image
                      src={item.primaryImage}
                      alt={item.name}
                      fill
                      unoptimized
                      className={`object-contain ${soldOut ? 'grayscale-[50%]' : ''}`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-50 via-purple-50 to-orange-50 text-[#8B5CF6]/40">
                      <Utensils className="h-10 w-10" />
                    </div>
                  )}

                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <DietaryBadge dietaryType={item.dietaryType} />
                    {item.isBestseller && <BestsellerBadge />}
                  </div>

                  {soldOut && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#111827]/45">
                      <Badge variant="red" className="px-3 py-1 text-xs">
                        {item.availabilityStatus === 'SOLD_OUT' ? 'Sold Out' : 'Unavailable'}
                      </Badge>
                    </div>
                  )}
                </div>

                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8B5CF6]">
                        {item.categoryName}
                      </p>
                      <h3 className="text-base font-bold text-[#111827]">{item.name}</h3>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-extrabold text-[#111827]">
                        {restaurant.currency} {item.price.toFixed(2)}
                      </p>
                      {item.compareAtPrice && item.compareAtPrice > item.price && (
                        <p className="text-xs text-[#94A3B8] line-through">
                          {restaurant.currency} {item.compareAtPrice.toFixed(2)}
                        </p>
                      )}
                    </div>
                  </div>

                  {item.shortDescription && (
                    <p className="line-clamp-2 text-xs text-[#64748B]">{item.shortDescription}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <PreparationTimeBadge minutes={item.preparationTime} />
                    {item.addonGroups.length > 0 && (
                      <Badge variant="default">
                        <Sparkles className="h-3 w-3" />
                        Customizable
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Read-only Dish Detail & Addon Preview Dialog */}
      <Dialog open={Boolean(activeItem)} onOpenChange={(open) => !open && setActiveItem(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {activeItem && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DietaryBadge dietaryType={activeItem.dietaryType} />
                  {activeItem.isBestseller && <BestsellerBadge />}
                  <AvailabilityBadge status={activeItem.availabilityStatus} />
                </div>
                <DialogTitle className="pt-1 text-xl">{activeItem.name}</DialogTitle>
                <DialogDescription>
                  {activeItem.categoryName} · {restaurant.currency} {activeItem.price.toFixed(2)}
                  {activeItem.servingSize ? ` · ${activeItem.servingSize}` : ''}
                </DialogDescription>
              </DialogHeader>

              {activeItem.primaryImage && (
                <div className="relative mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
                  <Image
                    src={activeItem.primaryImage}
                    alt={activeItem.name}
                    fill
                    unoptimized
                    className="object-contain"
                  />
                </div>
              )}

              {(activeItem.description || activeItem.shortDescription) && (
                <p className="text-sm leading-relaxed text-[#64748B]">
                  {activeItem.description || activeItem.shortDescription}
                </p>
              )}

              <div className="flex flex-wrap gap-2 text-xs text-[#64748B]">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2.5 py-1">
                  <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                  Prep ~{activeItem.preparationTime} min
                </span>
                {activeItem.calories !== undefined && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2.5 py-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                    {activeItem.calories} kcal
                  </span>
                )}
              </div>

              {activeItem.addonGroups.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h4 className="text-sm font-bold text-[#111827]">
                    Customization Options (Preview)
                  </h4>
                  <AddonSelectorPreview
                    groups={activeItem.addonGroups}
                    currency={restaurant.currency}
                  />
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
