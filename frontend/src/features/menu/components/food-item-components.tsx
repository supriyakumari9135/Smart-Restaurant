'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Flame,
  Plus,
  Sparkles,
  Trash2,
  Utensils,
} from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { AddonSelectorPreview } from '@/features/menu/components/addon-components';
import { FoodImageGallery, FoodImageUploader } from '@/features/menu/components/food-image-uploader';
import {
  AvailabilityBadge,
  AvailabilityToggle,
  BestsellerBadge,
  DietaryBadge,
  PreparationTimeBadge,
} from '@/features/menu/components/menu-badges';
import { extractApiErrorMessage } from '@/lib/api-client';
import { menuService } from '@/services/menu.service';
import {
  AddonGroupItem,
  DietaryType,
  ItemAvailabilityStatus,
  MenuCategoryItem,
  MenuItemImage,
  MenuItemSummary,
  MenuItemType,
  MenuItemVariant,
} from '@/types/phase4';

export function MenuItemCard({
  item,
  currency = 'INR',
  view = 'grid',
  canEdit,
  canDelete,
  canPublish,
  canToggleAvailability,
  onEdit,
  onDelete,
  onDuplicate,
  onTogglePublish,
  onToggleBestseller,
  onChangeAvailability,
}: {
  item: MenuItemSummary;
  currency?: string;
  view?: 'grid' | 'list';
  canEdit: boolean;
  canDelete: boolean;
  canPublish: boolean;
  canToggleAvailability: boolean;
  onEdit: (item: MenuItemSummary) => void;
  onDelete: (item: MenuItemSummary) => void;
  onDuplicate: (item: MenuItemSummary) => void;
  onTogglePublish: (item: MenuItemSummary) => void;
  onToggleBestseller: (item: MenuItemSummary) => void;
  onChangeAvailability: (item: MenuItemSummary, status: ItemAvailabilityStatus) => void;
}) {
  const imageSrc = item.primaryImage ?? item.images[0]?.url;

  if (view === 'list') {
    return (
      <Card className="card-surface-hover">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white">
              {imageSrc ? (
                <Image src={imageSrc} alt={item.name} fill unoptimized className="object-contain" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#8B5CF6]/40">
                  <Utensils className="h-6 w-6" />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <DietaryBadge dietaryType={item.dietaryType} compact />
                <span className="font-bold text-[#111827]">{item.name}</span>
                {item.isBestseller && <BestsellerBadge />}
                <Badge variant={item.isPublished ? 'default' : 'yellow'}>
                  {item.isPublished ? 'Published' : 'Draft'}
                </Badge>
              </div>
              <p className="text-xs text-[#64748B]">
                {item.category?.name ?? 'Uncategorized'} · {currency} {item.price.toFixed(2)} ·{' '}
                {item.preparationTime} min · {item.addonGroups.length} addon group(s)
                {(item.variants?.length ?? 0) > 0 && ` · ${item.variants!.length} variant(s)`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canToggleAvailability ? (
              <AvailabilityToggle
                value={item.availabilitySettings.status}
                onChange={(next) => onChangeAvailability(item, next)}
              />
            ) : (
              <AvailabilityBadge status={item.availabilitySettings.status} />
            )}

            {canPublish && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onTogglePublish(item)}
                title={item.isPublished ? 'Unpublish' : 'Publish'}
              >
                {item.isPublished ? (
                  <Eye className="h-4 w-4 text-[#2563EB]" />
                ) : (
                  <EyeOff className="h-4 w-4 text-[#64748B]" />
                )}
              </Button>
            )}

            {canEdit && (
              <>
                <Button size="sm" variant="secondary" onClick={() => onEdit(item)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onDuplicate(item)}
                  title="Duplicate"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </>
            )}

            {canDelete && (
              <Button size="sm" variant="ghost" onClick={() => onDelete(item)}>
                <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="card-surface-hover flex flex-col justify-between overflow-hidden">
      <div>
        <div className="relative aspect-square w-full bg-white">
          {imageSrc ? (
            <Image src={imageSrc} alt={item.name} fill unoptimized className="object-contain" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50 text-[#8B5CF6]/40">
              <Utensils className="h-10 w-10" />
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            <DietaryBadge dietaryType={item.dietaryType} />
            {item.isBestseller && <BestsellerBadge />}
            {item.isFeatured && <BestsellerBadge featured />}
          </div>

          <div className="absolute right-3 top-3">
            <Badge variant={item.isPublished ? 'default' : 'yellow'}>
              {item.isPublished ? 'Published' : 'Draft'}
            </Badge>
          </div>
        </div>

        <CardContent className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8B5CF6]">
                {item.category?.name ?? 'Category'}
              </p>
              <h3 className="text-base font-bold text-[#111827]">{item.name}</h3>
            </div>

            <div className="text-right">
              <p className="text-base font-extrabold text-[#111827]">
                {currency} {item.price.toFixed(2)}
              </p>
              {item.compareAtPrice && item.compareAtPrice > item.price && (
                <p className="text-xs text-[#94A3B8] line-through">
                  {currency} {item.compareAtPrice.toFixed(2)}
                </p>
              )}
            </div>
          </div>

          <p className="line-clamp-2 min-h-8 text-xs text-[#64748B]">
            {item.shortDescription || item.description || 'No description added yet.'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <PreparationTimeBadge minutes={item.preparationTime} />
            <AvailabilityBadge status={item.availabilitySettings.status} />
            {item.addonGroups.length > 0 && (
              <Badge variant="purple">
                <Sparkles className="h-3 w-3" />
                {item.addonGroups.length} add-ons
              </Badge>
            )}
          </div>
        </CardContent>
      </div>

      <div className="space-y-2 border-t border-[#E5E7EB] bg-[#F8FAFC]/60 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {canToggleAvailability ? (
            <AvailabilityToggle
              value={item.availabilitySettings.status}
              onChange={(next) => onChangeAvailability(item, next)}
            />
          ) : (
            <AvailabilityBadge status={item.availabilitySettings.status} />
          )}

          <div className="flex items-center gap-1">
            {canEdit && (
              <Button
                size="sm"
                variant={item.isBestseller ? 'orange' : 'ghost'}
                onClick={() => onToggleBestseller(item)}
                title="Toggle Bestseller"
              >
                <Flame className="h-3.5 w-3.5" />
              </Button>
            )}
            {canPublish && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onTogglePublish(item)}
                title={item.isPublished ? 'Unpublish' : 'Publish'}
              >
                {item.isPublished ? (
                  <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-[#64748B]" />
                )}
              </Button>
            )}
            {canEdit && (
              <>
                <Button size="sm" variant="secondary" onClick={() => onEdit(item)}>
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onDuplicate(item)}
                  title="Duplicate dish"
                >
                  <Copy className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
            {canDelete && (
              <Button size="sm" variant="ghost" onClick={() => onDelete(item)}>
                <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

const foodItemFormSchema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  subcategory: z.string().trim().max(80).optional(),
  name: z.string().trim().min(2, 'Food name is required').max(120),
  shortDescription: z.string().trim().max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  price: z.number({ message: 'Price is required' }).min(0, 'Price must be 0 or greater'),
  compareAtPrice: z.number().min(0).optional(),
  itemType: z.enum(['FOOD', 'BEVERAGE', 'DESSERT', 'COMBO', 'OTHER']),
  dietaryType: z.enum(['VEG', 'NON_VEG', 'EGG']),
  preparationTime: z.number().int().min(0).max(360),
  servingSize: z.string().trim().max(60).optional(),
  calories: z.number().int().min(0).max(10000).optional(),
  isBestseller: z.boolean(),
  isFeatured: z.boolean(),
  isPublished: z.boolean(),
  availabilityStatus: z.enum(['AVAILABLE', 'SOLD_OUT', 'TEMPORARILY_UNAVAILABLE']),
  tagsText: z.string().optional(),
});

type FoodItemFormValues = z.infer<typeof foodItemFormSchema>;

export function FoodItemForm({
  initialItem,
  categories,
  addonGroups,
  currency = 'INR',
  onSuccess,
  onCancel,
}: {
  initialItem?: MenuItemSummary | null;
  categories: MenuCategoryItem[];
  addonGroups: AddonGroupItem[];
  currency?: string;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [images, setImages] = React.useState<MenuItemImage[]>(initialItem?.images ?? []);
  const [selectedAddonIds, setSelectedAddonIds] = React.useState<string[]>(
    initialItem?.addonGroupIds ?? []
  );
  const [variants, setVariants] = React.useState<MenuItemVariant[]>(initialItem?.variants ?? []);
  const [variantRequired, setVariantRequired] = React.useState<boolean>(
    initialItem?.variantRequired ?? false
  );
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const addVariantRow = () => {
    setVariants((prev) => [
      ...prev,
      {
        name: '',
        size: '',
        flavour: '',
        portion: '',
        description: '',
        price: 0,
        isAvailable: true,
        isDefault: prev.length === 0,
      },
    ]);
  };

  const updateVariantRow = (index: number, patch: Partial<MenuItemVariant>) => {
    setVariants((prev) =>
      prev.map((row, idx) => {
        if (patch.isDefault) {
          return idx === index ? { ...row, ...patch, isDefault: true } : { ...row, isDefault: false };
        }
        return idx === index ? { ...row, ...patch } : row;
      })
    );
  };

  const removeVariantRow = (index: number) => {
    setVariants((prev) => prev.filter((_, idx) => idx !== index));
  };

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FoodItemFormValues>({
    resolver: zodResolver(foodItemFormSchema),
    defaultValues: {
      categoryId: initialItem?.categoryId ?? categories[0]?.id ?? '',
      subcategory: initialItem?.subcategory ?? '',
      name: initialItem?.name ?? '',
      shortDescription: initialItem?.shortDescription ?? '',
      description: initialItem?.description ?? '',
      price: initialItem?.price ?? 0,
      compareAtPrice: initialItem?.compareAtPrice,
      itemType: (initialItem?.itemType ?? 'FOOD') as MenuItemType,
      dietaryType: (initialItem?.dietaryType ?? 'VEG') as DietaryType,
      preparationTime: initialItem?.preparationTime ?? 15,
      servingSize: initialItem?.servingSize ?? '',
      calories: initialItem?.calories,
      isBestseller: initialItem?.isBestseller ?? false,
      isFeatured: initialItem?.isFeatured ?? false,
      isPublished: initialItem?.isPublished ?? true,
      availabilityStatus: initialItem?.availabilitySettings?.status ?? 'AVAILABLE',
      tagsText: (initialItem?.tags ?? []).join(', '),
    },
  });

  const previewValues = useWatch({ control });

  const attachedGroups = React.useMemo(
    () => addonGroups.filter((g) => selectedAddonIds.includes(g.id)),
    [addonGroups, selectedAddonIds]
  );

  const toggleAddonGroup = (groupId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId]
    );
  };

  const onSubmit = async (values: FoodItemFormValues) => {
    setSubmitError(null);
    const parsedTags = (values.tagsText ?? '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const primaryImage = images.find((img) => img.isPrimary)?.url ?? images[0]?.url;

    const payload = {
      categoryId: values.categoryId,
      subcategory: values.subcategory?.trim() || undefined,
      name: values.name.trim(),
      shortDescription: values.shortDescription?.trim() || undefined,
      description: values.description?.trim() || undefined,
      images,
      primaryImage,
      price: values.price,
      compareAtPrice:
        values.compareAtPrice !== undefined && !Number.isNaN(values.compareAtPrice)
          ? values.compareAtPrice
          : undefined,
      itemType: values.itemType,
      dietaryType: values.dietaryType,
      preparationTime: values.preparationTime,
      servingSize: values.servingSize?.trim() || undefined,
      calories:
        values.calories !== undefined && !Number.isNaN(values.calories)
          ? values.calories
          : undefined,
      isBestseller: values.isBestseller,
      isFeatured: values.isFeatured,
      isPublished: values.isPublished,
      isAvailable: values.availabilityStatus === 'AVAILABLE',
      availabilityStatus: values.availabilityStatus,
      tags: parsedTags,
      variants: variants
        .filter((v) => v.name.trim().length > 0)
        .map((v) => ({
          id: v.id,
          name: v.name.trim(),
          size: v.size?.trim() || undefined,
          flavour: v.flavour?.trim() || undefined,
          portion: v.portion?.trim() || undefined,
          description: v.description?.trim() || undefined,
          price: Number(v.price) || 0,
          isAvailable: Boolean(v.isAvailable),
          isDefault: Boolean(v.isDefault),
        })),
      variantRequired,
      addonGroupIds: selectedAddonIds,
    };

    try {
      if (initialItem) {
        await menuService.updateItem(initialItem.id, payload);
      } else {
        await menuService.createItem(payload);
      }
      onSuccess();
    } catch (err) {
      setSubmitError(extractApiErrorMessage(err));
    }
  };

  const previewPrimaryImage =
    images.find((img) => img.isPrimary)?.url ?? images[0]?.url ?? null;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* SECTION A: Basic Information */}
      <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
          Section A · Basic Information
        </h4>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#111827]">Food Name *</label>
            <Input placeholder="e.g. Classic Margherita Pizza" {...register('name')} />
            {errors.name && <p className="text-xs text-[#EF4444]">{errors.name.message}</p>}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#111827]">Category *</label>
            <select
              {...register('categoryId')}
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {errors.categoryId && (
              <p className="text-xs text-[#EF4444]">{errors.categoryId.message}</p>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#111827]">Subcategory (Optional)</label>
          <Input placeholder="e.g. Wood-Fired, Classic, Ice Cream" {...register('subcategory')} />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#111827]">Short Summary</label>
          <Input
            placeholder="San Marzano tomato, fresh buffalo mozzarella & basil"
            {...register('shortDescription')}
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#111827]">Full Description</label>
          <textarea
            rows={3}
            placeholder="Describe preparation style, ingredients, allergens..."
            className="w-full rounded-xl border border-[#E5E7EB] bg-white p-3 text-sm text-[#111827] focus:border-[#2563EB] focus:outline-none"
            {...register('description')}
          />
        </div>
      </div>

      {/* SECTION B: Food Images */}
      <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5CF6]">
          Section B · Food Images & Gallery
        </h4>
        <FoodImageUploader
          folder="items"
          onUploaded={(uploaded) =>
            setImages((prev) => [
              ...prev,
              {
                url: uploaded.url,
                publicId: uploaded.publicId,
                storageMode: uploaded.storageMode,
                isPrimary: prev.length === 0,
                displayOrder: prev.length,
              },
            ])
          }
        />
        <FoodImageGallery images={images} onChange={setImages} />
      </div>

      {/* SECTION C & D: Pricing + Classification */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#10B981]">
            Section C · Pricing ({currency === 'USD' || !currency ? 'INR' : currency} ₹)
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Base Price *</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                {...register('price', { valueAsNumber: true })}
              />
              {errors.price && <p className="text-xs text-[#EF4444]">{errors.price.message}</p>}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Compare-at Price</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                placeholder="Optional strikethrough"
                {...register('compareAtPrice', {
                  setValueAs: (v) => (v === '' ? undefined : Number(v)),
                })}
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#F97316]">
            Section D · Classification
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Dietary Type</label>
              <select
                {...register('dietaryType')}
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
              >
                <option value="VEG">Veg</option>
                <option value="NON_VEG">Non-Veg</option>
                <option value="EGG">Egg</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Food Type</label>
              <select
                {...register('itemType')}
                className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827]"
              >
                <option value="FOOD">Food</option>
                <option value="BEVERAGE">Beverage</option>
                <option value="DESSERT">Dessert</option>
                <option value="COMBO">Combo</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION E & G: Preparation + Visibility */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#EC4899]">
            Section E · Preparation Details
          </h4>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Prep Time (min)</label>
              <Input
                type="number"
                min={0}
                max={360}
                {...register('preparationTime', { valueAsNumber: true })}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Serving Size</label>
              <Input placeholder="e.g. 12 inch / 350g" {...register('servingSize')} />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#111827]">Calories (kcal)</label>
              <Input
                type="number"
                min={0}
                {...register('calories', {
                  setValueAs: (v) => (v === '' ? undefined : Number(v)),
                })}
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#111827]">Tags (comma separated)</label>
            <Input placeholder="spicy, gluten-free, chef-special" {...register('tagsText')} />
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
            Section G · Visibility & Availability
          </h4>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#111827]">Initial Availability</label>
            <select
              {...register('availabilityStatus')}
              className="h-11 w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 text-sm text-[#111827]"
            >
              <option value="AVAILABLE">Available</option>
              <option value="SOLD_OUT">Sold Out</option>
              <option value="TEMPORARILY_UNAVAILABLE">Temporarily Unavailable</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs font-medium text-[#111827]">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" {...register('isBestseller')} className="h-4 w-4 accent-[#2563EB]" />
              Mark Bestseller
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" {...register('isFeatured')} className="h-4 w-4 accent-[#2563EB]" />
              Featured Dish
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" {...register('isPublished')} className="h-4 w-4 accent-[#2563EB]" />
              Publish on Menu
            </label>
          </div>
        </div>
      </div>

      {/* SECTION F: Customization */}
      <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5CF6]">
          Section F · Customization & Add-on Groups
        </h4>
        {addonGroups.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            No add-on groups created yet. Visit Add-ons to create reusable sizes or toppings.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              {addonGroups.map((group) => {
                const checked = selectedAddonIds.includes(group.id);
                return (
                  <label
                    key={group.id}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      checked
                        ? 'border-[#2563EB] bg-blue-50/70'
                        : 'border-[#E5E7EB] bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAddonGroup(group.id)}
                        className="h-4 w-4 accent-[#2563EB]"
                      />
                      <span className="font-semibold text-[#111827]">{group.name}</span>
                    </div>
                    <Badge variant={group.isRequired ? 'orange' : 'neutral'}>
                      {group.selectionType} · {group.options.length} opts
                    </Badge>
                  </label>
                );
              })}
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-[#111827]">
                Customer Customization Preview
              </p>
              <AddonSelectorPreview groups={attachedGroups} currency={currency} />
            </div>
          </div>
        )}
      </div>

      {/* SECTION F2: Dynamic Variants & Portions (Sizes, Flavours, Portions) */}
      <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#EA580C]">
              Variants &amp; Portions (Sizes, Flavours, Portions)
            </h4>
            <p className="text-[11px] text-[#64748B]">
              Add multiple sizes (Small, Medium, Large), flavours (Chocolate, Vanilla), or portions
              (Half, Full) with individual INR prices and availability.
            </p>
          </div>
          <Button type="button" size="sm" variant="orange" onClick={addVariantRow}>
            <Plus className="h-3.5 w-3.5" />
            Add Variant
          </Button>
        </div>

        {variants.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#111827]">
            <input
              type="checkbox"
              checked={variantRequired}
              onChange={(e) => setVariantRequired(e.target.checked)}
              className="h-4 w-4 accent-[#EA580C]"
            />
            Require customer to select a variant before adding to cart
          </label>
        )}

        {variants.length === 0 ? (
          <p className="rounded-xl border border-dashed border-orange-200 bg-white/80 px-4 py-3 text-xs text-[#64748B]">
            No variants added yet. Click &ldquo;+ Add Variant&rdquo; to offer sizes, flavours, or
            portions under this single menu item.
          </p>
        ) : (
          <div className="space-y-2.5">
            {variants.map((variant, idx) => (
              <div
                key={variant.id ?? `variant-row-${idx}`}
                className="space-y-2 rounded-xl border border-[#E5E7EB] bg-white p-3"
              >
                <div className="grid gap-2 sm:grid-cols-5">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-semibold text-[#111827]">
                      Variant Name *
                    </label>
                    <Input
                      value={variant.name}
                      onChange={(e) => updateVariantRow(idx, { name: e.target.value })}
                      placeholder="e.g. Large / Half / Chocolate"
                      className="mt-0.5 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#111827]">Size</label>
                    <Input
                      value={variant.size ?? ''}
                      onChange={(e) => updateVariantRow(idx, { size: e.target.value })}
                      placeholder="Small / Large"
                      className="mt-0.5 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#111827]">Flavour</label>
                    <Input
                      value={variant.flavour ?? ''}
                      onChange={(e) => updateVariantRow(idx, { flavour: e.target.value })}
                      placeholder="Margherita / Choco"
                      className="mt-0.5 h-8 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#111827]">
                      Portion
                    </label>
                    <Input
                      value={variant.portion ?? ''}
                      onChange={(e) => updateVariantRow(idx, { portion: e.target.value })}
                      placeholder="Half / Full"
                      className="mt-0.5 h-8 text-xs"
                    />
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-3">
                    <label className="text-[11px] font-semibold text-[#111827]">
                      Price (₹) *
                    </label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      value={variant.price}
                      onChange={(e) =>
                        updateVariantRow(idx, { price: Number(e.target.value) || 0 })
                      }
                      className="mt-0.5 h-8 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="text-[11px] font-semibold text-[#111827]">
                      Optional Description
                    </label>
                    <Input
                      value={variant.description ?? ''}
                      onChange={(e) => updateVariantRow(idx, { description: e.target.value })}
                      placeholder="Serves 2 / 12-inch crust"
                      className="mt-0.5 h-8 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-4">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#111827]">
                      <input
                        type="checkbox"
                        checked={variant.isAvailable}
                        onChange={(e) =>
                          updateVariantRow(idx, { isAvailable: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-[#10B981]"
                      />
                      Available
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#111827]">
                      <input
                        type="checkbox"
                        checked={variant.isDefault}
                        onChange={(e) =>
                          updateVariantRow(idx, { isDefault: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-[#2563EB]"
                      />
                      Default
                    </label>
                    <button
                      type="button"
                      onClick={() => removeVariantRow(idx)}
                      aria-label="Delete variant"
                      className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-red-50 hover:text-[#EF4444]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION H: Final Customer Card Preview */}
      <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
          Section H · Final Customer Menu Card Preview
        </h4>
        <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-sm">
          <div className="relative aspect-square w-full bg-white">
            {previewPrimaryImage ? (
              <Image
                src={previewPrimaryImage}
                alt="Card preview"
                fill
                unoptimized
                className="object-contain"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#94A3B8]">
                <Utensils className="h-8 w-8" />
              </div>
            )}
            <div className="absolute left-2.5 top-2.5 flex gap-1.5">
              <DietaryBadge
                dietaryType={(previewValues.dietaryType ?? 'VEG') as DietaryType}
              />
              {previewValues.isBestseller && <BestsellerBadge />}
            </div>
          </div>
          <div className="space-y-1.5 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <p className="font-bold text-[#111827]">
                {previewValues.name || 'Dish Name Preview'}
              </p>
              <p className="font-extrabold text-[#2563EB]">
                {currency} {Number(previewValues.price ?? 0).toFixed(2)}
              </p>
            </div>
            <p className="text-xs text-[#64748B]">
              {previewValues.shortDescription || 'Appetizing short description preview.'}
            </p>
            <div className="flex items-center justify-between pt-1">
              <PreparationTimeBadge minutes={Number(previewValues.preparationTime ?? 15)} />
              <AvailabilityBadge
                status={previewValues.availabilityStatus ?? 'AVAILABLE'}
              />
            </div>
          </div>
        </div>
      </div>

      {submitError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#EF4444]">
          {submitError}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : initialItem ? 'Save Food Item' : 'Create Food Item'}
        </Button>
      </div>
    </form>
  );
}
