'use client';

import {
  ArrowLeft,
  ArrowRight,
  Crop,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Star,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import Image from 'next/image';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { extractApiErrorMessage } from '@/lib/api-client';
import { menuService } from '@/services/menu.service';
import { MenuItemImage } from '@/types/phase4';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const CROP_VIEWPORT_SIZE = 280;
const OUTPUT_SQUARE_SIZE = 800;

interface CropSession {
  file: File;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}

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

  const [cropSession, setCropSession] = React.useState<CropSession | null>(null);
  const [scale, setScale] = React.useState(1);
  const [offset, setOffset] = React.useState({ x: 0, y: 0 });
  const dragStateRef = React.useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  React.useEffect(() => {
    return () => {
      if (cropSession?.objectUrl) {
        URL.revokeObjectURL(cropSession.objectUrl);
      }
    };
  }, [cropSession]);

  const closeCropModal = () => {
    if (cropSession?.objectUrl) {
      URL.revokeObjectURL(cropSession.objectUrl);
    }
    setCropSession(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const fitScale = React.useMemo(() => {
    if (!cropSession) return 1;
    return Math.min(
      CROP_VIEWPORT_SIZE / cropSession.naturalWidth,
      CROP_VIEWPORT_SIZE / cropSession.naturalHeight
    );
  }, [cropSession]);

  const fillScale = React.useMemo(() => {
    if (!cropSession) return 1;
    return Math.max(
      CROP_VIEWPORT_SIZE / cropSession.naturalWidth,
      CROP_VIEWPORT_SIZE / cropSession.naturalHeight
    );
  }, [cropSession]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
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
    const objectUrl = URL.createObjectURL(file);
    const probe = new window.Image();
    probe.onload = () => {
      const initialFit = Math.min(
        CROP_VIEWPORT_SIZE / probe.naturalWidth,
        CROP_VIEWPORT_SIZE / probe.naturalHeight
      );
      setCropSession({
        file,
        objectUrl,
        naturalWidth: probe.naturalWidth,
        naturalHeight: probe.naturalHeight,
      });
      setScale(initialFit);
      setOffset({ x: 0, y: 0 });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setError('Unable to read the selected image file.');
      if (inputRef.current) inputRef.current.value = '';
    };
    probe.src = objectUrl;
  };

  const handleCropAndUpload = async () => {
    if (!cropSession) return;
    setError(null);
    setUploading(true);
    setProgress(10);

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new window.Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load image for cropping'));
        el.src = cropSession.objectUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SQUARE_SIZE;
      canvas.height = OUTPUT_SQUARE_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas 2D context is unavailable');
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, OUTPUT_SQUARE_SIZE, OUTPUT_SQUARE_SIZE);

      const ratio = OUTPUT_SQUARE_SIZE / CROP_VIEWPORT_SIZE;
      const drawW = cropSession.naturalWidth * scale * ratio;
      const drawH = cropSession.naturalHeight * scale * ratio;
      const drawX = (OUTPUT_SQUARE_SIZE - drawW) / 2 + offset.x * ratio;
      const drawY = (OUTPUT_SQUARE_SIZE - drawH) / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const outputMime =
        cropSession.file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      const outputExt = outputMime === 'image/png' ? 'png' : 'jpg';
      const baseName = cropSession.file.name.replace(/\.[^/.]+$/, '') || 'dish';

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, outputMime, 0.92)
      );
      if (!blob) {
        throw new Error('Failed to generate cropped square image');
      }

      const squareFile = new File([blob], `${baseName}-square.${outputExt}`, {
        type: outputMime,
      });

      closeCropModal();

      const uploaded = await menuService.uploadMenuImage(squareFile, folder, (pct) =>
        setProgress(pct)
      );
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
          {uploading ? `Uploading (${progress}%)` : 'Crop & Upload Square Photo'}
        </Button>
        <span className="text-xs text-[#64748B]">
          1:1 Square Crop · JPEG, PNG, WebP · Max 5 MB
        </span>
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

      <Dialog
        open={Boolean(cropSession)}
        onOpenChange={(open) => {
          if (!open) closeCropModal();
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Crop className="h-4 w-4 text-[#2563EB]" />
              Crop Square Photo (1:1)
            </DialogTitle>
            <DialogDescription>
              Drag to reposition and adjust zoom so your entire dish fits cleanly in a square.
            </DialogDescription>
          </DialogHeader>

          {cropSession && (
            <div className="space-y-4">
              <div className="flex justify-center">
                <div
                  className="relative cursor-grab overflow-hidden rounded-2xl border-2 border-[#2563EB] bg-white shadow-sm active:cursor-grabbing"
                  style={{ width: CROP_VIEWPORT_SIZE, height: CROP_VIEWPORT_SIZE }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    dragStateRef.current = {
                      dragging: true,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: offset.x,
                      origY: offset.y,
                    };
                  }}
                  onPointerMove={(e) => {
                    if (!dragStateRef.current.dragging) return;
                    setOffset({
                      x: dragStateRef.current.origX + (e.clientX - dragStateRef.current.startX),
                      y: dragStateRef.current.origY + (e.clientY - dragStateRef.current.startY),
                    });
                  }}
                  onPointerUp={() => {
                    dragStateRef.current.dragging = false;
                  }}
                  onPointerCancel={() => {
                    dragStateRef.current.dragging = false;
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cropSession.objectUrl}
                    alt="Square crop preview"
                    draggable={false}
                    className="pointer-events-none select-none max-w-none"
                    style={{
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      width: cropSession.naturalWidth * scale,
                      height: cropSession.naturalHeight * scale,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-blue-400/20" />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <ZoomIn className="h-3.5 w-3.5 text-[#2563EB]" />
                    Zoom
                  </span>
                  <span>{Math.round((scale / fitScale) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={fitScale * 0.6}
                  max={fillScale * 3}
                  step={0.01}
                  value={scale}
                  onChange={(e) => setScale(Number(e.target.value))}
                  className="w-full accent-[#2563EB]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setScale(fitScale);
                      setOffset({ x: 0, y: 0 });
                    }}
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    Fit Whole
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setScale(fillScale);
                      setOffset({ x: 0, y: 0 });
                    }}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    Fill Square
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setScale(fitScale);
                      setOffset({ x: 0, y: 0 });
                    }}
                    title="Reset"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="ghost" onClick={closeCropModal}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={uploading}
                    onClick={handleCropAndUpload}
                  >
                    <Crop className="h-3.5 w-3.5" />
                    Crop & Upload
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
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
          <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-white">
            <Image
              src={img.url}
              alt={`Dish photo ${idx + 1}`}
              fill
              unoptimized
              className="object-contain"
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
