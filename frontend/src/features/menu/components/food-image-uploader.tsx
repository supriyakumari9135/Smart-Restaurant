'use client';

import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, Trash2 } from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { extractApiErrorMessage } from '@/lib/api-client';
import { menuService } from '@/services/menu.service';
import { MenuItemImage } from '@/types/phase4';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function FoodImageUploader({
  folder = 'items',
  onUploaded,
}: {
  folder?: 'items' | 'categories';
  onUploaded: (image: MenuItemImage & { imageRecordId: string }) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [progress, setProgress] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Only JPEG, PNG, and WebP images are supported.');
      event.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError('File size exceeds the 5 MB limit.');
      event.target.value = '';
      return;
    }

    setError(null);
    setUploading(true);
    setProgress(10);

    try {
      const uploaded = await menuService.uploadMenuImage(file, folder, (pct) => setProgress(pct));
      onUploaded({
        imageRecordId: uploaded.id,
        url: uploaded.url,
        publicId: uploaded.publicId,
        storageMode: uploaded.storageMode,
        isPrimary: false,
        displayOrder: 0,
      });
    } catch (err) {
      setError(extractApiErrorMessage(err));
    } finally {
      setUploading(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
        <Button
          type="button"
          variant="outline"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
          ) : (
            <ImagePlus className="h-4 w-4 text-[#2563EB]" />
          )}
          {uploading ? `Uploading (${progress}%)` : 'Upload Food Photo'}
        </Button>
        <span className="text-xs text-[#64748B]">JPEG, PNG, WebP · Max 5 MB</span>
      </div>

      {uploading && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5E7EB]">
          <div
            className="h-full bg-[#2563EB] transition-all"
            style={{ width: `${Math.max(progress, 12)}%` }}
          />
        </div>
      )}

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-[#EF4444]">
          {error}
        </p>
      )}
    </div>
  );
}

export function FoodImageGallery({
  images,
  onChange,
}: {
  images: MenuItemImage[];
  onChange: (nextImages: MenuItemImage[]) => void;
}) {
  const handleSetPrimary = (targetIndex: number) => {
    onChange(
      images.map((img, idx) => ({
        ...img,
        isPrimary: idx === targetIndex,
      }))
    );
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    const copy = [...images];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    onChange(
      copy.map((img, idx) => ({
        ...img,
        displayOrder: idx,
      }))
    );
  };

  const handleRemove = (index: number) => {
    const filtered = images.filter((_, idx) => idx !== index);
    if (filtered.length > 0 && !filtered.some((img) => img.isPrimary)) {
      filtered[0] = { ...filtered[0], isPrimary: true };
    }
    onChange(
      filtered.map((img, idx) => ({
        ...img,
        displayOrder: idx,
      }))
    );
  };

  if (images.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-4 text-center text-xs text-[#64748B]">
        No food images uploaded yet. Upload photos to preview customer dish presentation.
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {images.map((img, idx) => (
        <div
          key={`${img.url}-${idx}`}
          className={`overflow-hidden rounded-xl border bg-white p-2 ${
            img.isPrimary ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20' : 'border-[#E5E7EB]'
          }`}
        >
          <div className="relative h-28 w-full overflow-hidden rounded-lg bg-[#F8FAFC]">
            <Image
              src={img.url}
              alt={`Dish photo ${idx + 1}`}
              fill
              unoptimized
              className="object-cover"
            />
            {img.isPrimary && (
              <span className="absolute left-2 top-2 rounded-full bg-[#2563EB] px-2 py-0.5 text-[10px] font-semibold text-white">
                Primary
              </span>
            )}
          </div>

          <div className="mt-2 flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={idx === 0}
                onClick={() => handleMove(idx, -1)}
                title="Move left"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={idx === images.length - 1}
                onClick={() => handleMove(idx, 1)}
                title="Move right"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="flex items-center gap-1">
              {!img.isPrimary && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleSetPrimary(idx)}
                >
                  <Star className="h-3 w-3 text-[#F59E0B]" />
                  Primary
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => handleRemove(idx)}
                title="Remove image"
              >
                <Trash2 className="h-3.5 w-3.5 text-[#EF4444]" />
              </Button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
