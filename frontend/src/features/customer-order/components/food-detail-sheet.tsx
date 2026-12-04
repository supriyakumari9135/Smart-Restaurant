'use client';

import { Minus, Plus, Sparkles, Utensils } from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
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
import {
  BestsellerBadge,
  DietaryBadge,
  PreparationTimeBadge,
} from '@/features/menu/components/menu-badges';
import {
  CartAddonGroupSelection,
  CustomerCartEntry,
  PublicMenuDetailResponse,
  SelectedVariantSnapshot,
} from '@/types/phase5';

interface FoodDetailSheetProps {
  open: boolean;
  item: PublicMenuDetailResponse | null;
  currency: string;
  canOrder: boolean;
  editingCartEntry?: CustomerCartEntry | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: {
    selectedVariant?: SelectedVariantSnapshot;
    selectedAddons: CartAddonGroupSelection[];
    quantity: number;
    specialInstructions?: string;
  }) => void;
}

function FoodDetailInnerForm({
  item,
  currency,
  canOrder,
  editingCartEntry,
  onCancel,
  onSubmit,
}: {
  item: PublicMenuDetailResponse;
  currency: string;
  canOrder: boolean;
  editingCartEntry?: CustomerCartEntry | null;
  onCancel: () => void;
  onSubmit: FoodDetailSheetProps['onSubmit'];
}) {
  const initialSelections = React.useMemo(() => {
    const map: Record<string, string[]> = {};
    if (editingCartEntry) {
      for (const sel of editingCartEntry.selectedAddons) {
        map[sel.addonGroupId] = sel.options.map((o) => o.optionId);
      }
      return map;
    }
    // Pre-select first available option on required SINGLE groups for convenience
    for (const group of item.addonGroups) {
      if (group.isRequired && group.selectionType === 'SINGLE') {
        const firstAvail = group.options.find((o) => o.isAvailable);
        if (firstAvail) {
          map[group.id] = [firstAvail.id];
        }
      }
    }
    return map;
  }, [editingCartEntry, item.addonGroups]);

  const variants = React.useMemo(() => item.variants ?? [], [item.variants]);
  const [selectedVariantId, setSelectedVariantId] = React.useState<string>(() => {
    if (editingCartEntry?.selectedVariant?.variantId) {
      return editingCartEntry.selectedVariant.variantId;
    }
    const defaultAvail = variants.find((v) => v.isDefault && v.isAvailable);
    if (defaultAvail?.id) return defaultAvail.id;
    const firstAvail = variants.find((v) => v.isAvailable);
    return !item.variantRequired && firstAvail?.id ? firstAvail.id : '';
  });

  const [selectedByGroup, setSelectedByGroup] =
    React.useState<Record<string, string[]>>(initialSelections);
  const [quantity, setQuantity] = React.useState(editingCartEntry?.quantity ?? 1);
  const [specialInstructions, setSpecialInstructions] = React.useState(
    editingCartEntry?.specialInstructions ?? ''
  );
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const toggleOption = (groupId: string, optionId: string, type: 'SINGLE' | 'MULTIPLE', max: number) => {
    setValidationError(null);
    setSelectedByGroup((prev) => {
      const current = prev[groupId] ?? [];
      if (type === 'SINGLE') {
        return { ...prev, [groupId]: [optionId] };
      }
      if (current.includes(optionId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== optionId) };
      }
      if (current.length >= max) {
        return prev;
      }
      return { ...prev, [groupId]: [...current, optionId] };
    });
  };

  const selectedGroupsList = React.useMemo<CartAddonGroupSelection[]>(() => {
    const result: CartAddonGroupSelection[] = [];
    for (const group of item.addonGroups) {
      const chosenIds = selectedByGroup[group.id] ?? [];
      if (chosenIds.length === 0) continue;
      const chosenOptions = group.options
        .filter((o) => chosenIds.includes(o.id) && o.isAvailable)
        .map((o) => ({
          optionId: o.id,
          optionName: o.name,
          optionPrice: o.price,
        }));
      if (chosenOptions.length > 0) {
        result.push({
          addonGroupId: group.id,
          groupName: group.name,
          options: chosenOptions,
        });
      }
    }
    return result;
  }, [item.addonGroups, selectedByGroup]);

  const addonsPerUnit = React.useMemo(
    () =>
      selectedGroupsList.reduce(
        (sum, group) => sum + group.options.reduce((gSum, opt) => gSum + opt.optionPrice, 0),
        0
      ),
    [selectedGroupsList]
  );

  const selectedVariantObj = React.useMemo(
    () => variants.find((v) => v.id === selectedVariantId),
    [selectedVariantId, variants]
  );

  const effectiveBasePrice = selectedVariantObj ? selectedVariantObj.price : item.price;
  const unitPrice = effectiveBasePrice + addonsPerUnit;
  const lineTotal = unitPrice * quantity;

  const handleConfirm = () => {
    if (variants.length > 0 && item.variantRequired && !selectedVariantObj) {
      setValidationError('Please select a variant before adding this item to your cart.');
      return;
    }
    if (selectedVariantObj && !selectedVariantObj.isAvailable) {
      setValidationError(`"${selectedVariantObj.name}" is currently unavailable.`);
      return;
    }

    for (const group of item.addonGroups) {
      const chosen = selectedByGroup[group.id] ?? [];
      const minRequired = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections;
      if (chosen.length < minRequired) {
        setValidationError(
          `Please select at least ${minRequired} option(s) for "${group.name}".`
        );
        return;
      }
      if (chosen.length > group.maxSelections) {
        setValidationError(
          `You can select up to ${group.maxSelections} option(s) for "${group.name}".`
        );
        return;
      }
    }

    onSubmit({
      selectedVariant: selectedVariantObj?.id
        ? {
            variantId: selectedVariantObj.id,
            name: selectedVariantObj.name,
            size: selectedVariantObj.size,
            flavour: selectedVariantObj.flavour,
            portion: selectedVariantObj.portion,
            price: selectedVariantObj.price,
          }
        : undefined,
      selectedAddons: selectedGroupsList,
      quantity,
      specialInstructions: specialInstructions.trim() || undefined,
    });
  };

  const isSoldOut = !item.isAvailable;

  return (
    <div className="space-y-4">
      <div className="relative mx-auto aspect-square w-full max-w-[280px] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white">
        {item.primaryImage ? (
          <Image
            src={item.primaryImage}
            alt={item.name}
            fill
            unoptimized
            className="object-contain"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
            <Utensils className="h-10 w-10" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <DietaryBadge dietaryType={item.dietaryType} />
          {item.isBestseller && <BestsellerBadge />}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F97316]">
            {item.categoryName}
          </p>
          <PreparationTimeBadge minutes={item.preparationTime} />
        </div>
        {(item.description || item.shortDescription) && (
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B]">
            {item.description || item.shortDescription}
          </p>
        )}
        <p className="mt-2 text-lg font-extrabold text-[#111827]">
          {currency} {item.price.toFixed(2)}
        </p>
      </div>

      {variants.length > 0 && (
        <div className="space-y-2.5 border-t border-[#E5E7EB] pt-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-sm font-bold text-[#111827]">Select Size / Variant / Portion</p>
              <p className="text-xs text-[#64748B]">
                Choose your preferred option to see exact pricing
              </p>
            </div>
            <Badge variant={item.variantRequired ? 'orange' : 'neutral'}>
              {item.variantRequired ? 'Required' : 'Optional'}
            </Badge>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {variants.map((variant) => {
              const isSelected = Boolean(variant.id && selectedVariantId === variant.id);
              const metaParts = [variant.size, variant.flavour, variant.portion].filter(Boolean);
              return (
                <button
                  key={variant.id ?? variant.name}
                  type="button"
                  disabled={!variant.isAvailable}
                  onClick={() => {
                    if (variant.id) {
                      setValidationError(null);
                      setSelectedVariantId(variant.id);
                    }
                  }}
                  className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                    !variant.isAvailable
                      ? 'cursor-not-allowed border-[#E5E7EB] bg-slate-100 opacity-55'
                      : isSelected
                        ? 'border-[#EA580C] bg-orange-50/70 ring-1 ring-[#EA580C]'
                        : 'border-[#E5E7EB] bg-white hover:border-orange-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#111827]">
                          {variant.name}
                        </span>
                        {variant.isDefault && (
                          <Badge variant="green" className="px-1.5 py-0 text-[10px]">
                            Recommended
                          </Badge>
                        )}
                      </div>
                      {metaParts.length > 0 && (
                        <p className="mt-0.5 text-[11px] font-medium text-[#64748B]">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                      {variant.description && (
                        <p className="mt-0.5 text-[11px] text-[#94A3B8]">
                          {variant.description}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 text-xs font-extrabold text-[#111827]">
                      {variant.isAvailable ? `₹${variant.price.toFixed(0)}` : 'Unavailable'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {item.addonGroups.length > 0 && (
        <div className="space-y-3 border-t border-[#E5E7EB] pt-3">
          {item.addonGroups.map((group) => {
            const chosen = selectedByGroup[group.id] ?? [];
            return (
              <div
                key={group.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5"
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#111827]">{group.name}</p>
                    {group.description && (
                      <p className="text-xs text-[#64748B]">{group.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={group.isRequired ? 'orange' : 'neutral'}>
                      {group.isRequired ? 'Required' : 'Optional'}
                    </Badge>
                    <Badge variant="default">
                      {group.selectionType === 'SINGLE'
                        ? 'Choose 1'
                        : `Max ${group.maxSelections}`}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {group.options.map((opt) => {
                    const checked = chosen.includes(opt.id);
                    return (
                      <label
                        key={opt.id}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                          !opt.isAvailable
                            ? 'cursor-not-allowed border-[#E5E7EB] bg-white/60 text-[#94A3B8]'
                            : checked
                              ? 'border-[#F97316] bg-orange-50/70 text-[#111827]'
                              : 'border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type={group.selectionType === 'SINGLE' ? 'radio' : 'checkbox'}
                            name={`cust-group-${group.id}`}
                            disabled={!opt.isAvailable}
                            checked={checked}
                            onChange={() =>
                              toggleOption(
                                group.id,
                                opt.id,
                                group.selectionType,
                                group.maxSelections
                              )
                            }
                            className="h-4 w-4 accent-[#F97316]"
                          />
                          <span className="font-semibold">
                            {opt.name}
                            {!opt.isAvailable && ' (Unavailable)'}
                          </span>
                        </div>
                        <span className="font-bold text-[#F97316]">
                          {opt.price > 0 ? `+${currency} ${opt.price.toFixed(2)}` : 'Included'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">
          Cooking Instructions (Optional)
        </label>
        <input
          type="text"
          maxLength={300}
          placeholder="e.g. Less spicy, no onions, extra crispy..."
          value={specialInstructions}
          onChange={(event) => setSpecialInstructions(event.target.value)}
          className="h-10 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827] placeholder:text-[#94A3B8] focus:border-[#F97316] focus:bg-white focus:outline-none"
        />
      </div>

      {validationError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
          {validationError}
        </div>
      )}

      <DialogFooter className="flex-row items-center justify-between gap-3 border-t border-[#E5E7EB] pt-3">
        <div className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-1">
          <button
            type="button"
            disabled={quantity <= 1}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#111827] hover:bg-white disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-7 text-center text-sm font-bold text-[#111827]">{quantity}</span>
          <button
            type="button"
            disabled={quantity >= 50}
            onClick={() => setQuantity((q) => Math.min(50, q + 1))}
            aria-label="Increase quantity"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#111827] hover:bg-white disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="orange"
            disabled={!canOrder || isSoldOut}
            onClick={handleConfirm}
            className="flex-1 sm:flex-none"
          >
            <Sparkles className="h-4 w-4" />
            {isSoldOut
              ? 'Sold Out'
              : editingCartEntry
                ? `Update · ${currency} ${lineTotal.toFixed(2)}`
                : `Add · ${currency} ${lineTotal.toFixed(2)}`}
          </Button>
        </div>
      </DialogFooter>
    </div>
  );
}

export function FoodDetailSheet({
  open,
  item,
  currency,
  canOrder,
  editingCartEntry,
  onOpenChange,
  onSubmit,
}: FoodDetailSheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{item?.name ?? 'Dish Details'}</DialogTitle>
          <DialogDescription>
            {editingCartEntry
              ? 'Modify your customizations or quantity below.'
              : 'Customize add-ons and quantity before adding to your order.'}
          </DialogDescription>
        </DialogHeader>
        {item && (
          <FoodDetailInnerForm
            key={`${item.id}-${editingCartEntry?.cartKey ?? 'add'}`}
            item={item}
            currency={currency}
            canOrder={canOrder}
            editingCartEntry={editingCartEntry}
            onCancel={() => onOpenChange(false)}
            onSubmit={(payload) => {
              onSubmit(payload);
              onOpenChange(false);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
