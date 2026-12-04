'use client';

import { ArrowDown, ArrowUp, Edit3, Eye, EyeOff, FolderKanban, Trash2 } from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FoodImageUploader } from '@/features/menu/components/food-image-uploader';
import { extractApiErrorMessage } from '@/lib/api-client';
import { menuService } from '@/services/menu.service';
import { MenuCategoryItem } from '@/types/phase4';

export function MenuCategoryCard({
  category,
  canManage,
  isFirst,
  isLast,
  onEdit,
  onDelete,
  onToggleActive,
  onTogglePublished,
  onMove,
}: {
  category: MenuCategoryItem;
  canManage: boolean;
  isFirst: boolean;
  isLast: boolean;
  onEdit: (category: MenuCategoryItem) => void;
  onDelete: (category: MenuCategoryItem) => void;
  onToggleActive: (category: MenuCategoryItem) => void;
  onTogglePublished: (category: MenuCategoryItem) => void;
  onMove: (category: MenuCategoryItem, direction: -1 | 1) => void;
}) {
  return (
    <Card className="card-surface-hover overflow-hidden">
      <div className="relative h-32 w-full bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50">
        {category.image ? (
          <Image
            src={category.image}
            alt={category.name}
            fill
            unoptimized
            className="object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[#8B5CF6]/40">
            <FolderKanban className="h-10 w-10" />
          </div>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <Badge variant={category.isActive ? 'green' : 'neutral'}>
            {category.isActive ? 'Active' : 'Inactive'}
          </Badge>
          <Badge variant={category.isPublished ? 'default' : 'yellow'}>
            {category.isPublished ? 'Published' : 'Draft'}
          </Badge>
        </div>
        <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-bold text-[#111827] shadow-xs">
          #{category.displayOrder + 1}
        </span>
      </div>

      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">{category.name}</CardTitle>
            <CardDescription className="text-xs">/{category.slug}</CardDescription>
          </div>
          <Badge variant="purple">{category.itemCount} items</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <p className="line-clamp-2 min-h-8 text-xs text-[#64748B]">
          {category.description || 'No description provided for this category.'}
        </p>

        {(!category.isActive || !category.isPublished) && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
            Hidden from customer QR menu until both Active and Published are enabled.
          </p>
        )}

        {canManage && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] pt-3">
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                disabled={isFirst}
                onClick={() => onMove(category, -1)}
                title="Move up"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={isLast}
                onClick={() => onMove(category, 1)}
                title="Move down"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onTogglePublished(category)}
                title={category.isPublished ? 'Unpublish category' : 'Publish category'}
              >
                {category.isPublished ? (
                  <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5 text-[#64748B]" />
                )}
              </Button>
            </div>

            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="outline" onClick={() => onToggleActive(category)}>
                {category.isActive ? 'Deactivate' : 'Activate'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => onEdit(category)}>
                <Edit3 className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => onDelete(category)}>
                <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CategoryForm({
  initialCategory,
  onSuccess,
  onCancel,
}: {
  initialCategory?: MenuCategoryItem | null;
  onSuccess: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = React.useState(initialCategory?.name ?? '');
  const [description, setDescription] = React.useState(initialCategory?.description ?? '');
  const [image, setImage] = React.useState(initialCategory?.image ?? '');
  const [displayOrder, setDisplayOrder] = React.useState(
    String(initialCategory?.displayOrder ?? 0)
  );
  const [isActive, setIsActive] = React.useState(initialCategory?.isActive ?? true);
  const [isPublished, setIsPublished] = React.useState(initialCategory?.isPublished ?? true);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        image: image.trim() || undefined,
        displayOrder: Number(displayOrder) || 0,
        isActive,
        isPublished,
      };
      if (initialCategory) {
        await menuService.updateCategory(initialCategory.id, payload);
      } else {
        await menuService.createCategory(payload);
      }
      onSuccess();
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Category Name *</label>
          <Input
            placeholder="e.g. Wood-Fired Pizza, Beverages"
            required
            minLength={2}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#111827]">Display Order</label>
          <Input
            type="number"
            min={0}
            value={displayOrder}
            onChange={(event) => setDisplayOrder(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-semibold text-[#111827]">Description</label>
        <textarea
          rows={2}
          placeholder="Short appetizing section intro..."
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="w-full rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-sm text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        <label className="text-xs font-semibold text-[#111827]">Category Cover Image</label>
        <FoodImageUploader
          folder="categories"
          onUploaded={(uploaded) => setImage(uploaded.url)}
        />
        {image && (
          <div className="relative h-24 w-44 overflow-hidden rounded-xl border border-[#E5E7EB]">
            <Image src={image} alt="Category preview" fill unoptimized className="object-cover" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="h-4 w-4 accent-[#2563EB]"
          />
          Active Category
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#111827]">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(event) => setIsPublished(event.target.checked)}
            className="h-4 w-4 accent-[#2563EB]"
          />
          Published on Public Menu
        </label>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-[#EF4444]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : initialCategory ? 'Save Category' : 'Create Category'}
        </Button>
      </div>
    </form>
  );
}
