import type { BadgeProps } from '@/components/ui/badge';
import type { ReservationStatusEnum, TableStatusEnum } from '@/types/phase3';

export interface TableStatusMeta {
  label: string;
  variant: NonNullable<BadgeProps['variant']>;
  dotClass: string;
}

export const TABLE_STATUS_META: Record<TableStatusEnum, TableStatusMeta> = {
  AVAILABLE: { label: 'Available', variant: 'green', dotClass: 'bg-[#10B981]' },
  RESERVED: { label: 'Reserved', variant: 'purple', dotClass: 'bg-[#8B5CF6]' },
  OCCUPIED: { label: 'Occupied', variant: 'orange', dotClass: 'bg-[#F97316]' },
  ORDERING: { label: 'Ordering', variant: 'default', dotClass: 'bg-[#2563EB]' },
  SERVING: { label: 'Serving', variant: 'pink', dotClass: 'bg-[#EC4899]' },
  BILL_REQUESTED: { label: 'Bill Requested', variant: 'yellow', dotClass: 'bg-[#FACC15]' },
  CLEANING: { label: 'Cleaning', variant: 'neutral', dotClass: 'bg-[#64748B]' },
  INACTIVE: { label: 'Inactive', variant: 'red', dotClass: 'bg-[#EF4444]' },
};

export const RESERVATION_STATUS_META: Record<
  ReservationStatusEnum,
  { label: string; variant: NonNullable<BadgeProps['variant']> }
> = {
  PENDING: { label: 'Pending', variant: 'yellow' },
  CONFIRMED: { label: 'Confirmed', variant: 'default' },
  SEATED: { label: 'Seated', variant: 'green' },
  COMPLETED: { label: 'Completed', variant: 'neutral' },
  CANCELLED: { label: 'Cancelled', variant: 'red' },
  NO_SHOW: { label: 'No Show', variant: 'orange' },
};

export function normalizePublicQrUrl(qrUrl?: string | null): string | null {
  if (!qrUrl) {
    return null;
  }
  const trimmed = qrUrl.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      const targetOrigin =
        typeof window !== 'undefined' &&
        window.location.hostname !== 'localhost' &&
        window.location.hostname !== '127.0.0.1'
          ? 'https://www.restroonly.co.in'
          : 'https://www.restroonly.co.in';
      return `${targetOrigin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
