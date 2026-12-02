import { Clock, Flame, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DietaryType, ItemAvailabilityStatus } from '@/types/phase4';

const DIETARY_META: Record<
  DietaryType,
  { label: string; borderClass: string; dotClass: string; textClass: string }
> = {
  VEG: {
    label: 'Veg',
    borderClass: 'border-[#10B981]',
    dotClass: 'bg-[#10B981]',
    textClass: 'text-[#059669]',
  },
  NON_VEG: {
    label: 'Non-Veg',
    borderClass: 'border-[#EF4444]',
    dotClass: 'bg-[#EF4444]',
    textClass: 'text-[#DC2626]',
  },
  EGG: {
    label: 'Egg',
    borderClass: 'border-[#F59E0B]',
    dotClass: 'bg-[#F59E0B]',
    textClass: 'text-[#D97706]',
  },
};

export function DietaryBadge({
  dietaryType,
  compact = false,
}: {
  dietaryType: DietaryType;
  compact?: boolean;
}) {
  const meta = DIETARY_META[dietaryType] ?? DIETARY_META.VEG;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border bg-white px-2 py-0.5 text-[11px] font-semibold ${meta.borderClass} ${meta.textClass}`}
      title={meta.label}
    >
      <span
        className={`flex h-3 w-3 items-center justify-center rounded-[3px] border ${meta.borderClass}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      </span>
      {!compact && <span>{meta.label}</span>}
    </span>
  );
}

export function BestsellerBadge({ featured = false }: { featured?: boolean }) {
  return (
    <Badge variant={featured ? 'purple' : 'orange'}>
      {featured ? <Sparkles className="h-3 w-3" /> : <Flame className="h-3 w-3" />}
      {featured ? 'Featured' : 'Bestseller'}
    </Badge>
  );
}

const AVAILABILITY_META: Record<
  ItemAvailabilityStatus,
  { label: string; variant: 'green' | 'red' | 'yellow' }
> = {
  AVAILABLE: { label: 'Available', variant: 'green' },
  SOLD_OUT: { label: 'Sold Out', variant: 'red' },
  TEMPORARILY_UNAVAILABLE: { label: 'Temp Unavailable', variant: 'yellow' },
};

export function AvailabilityBadge({ status }: { status: ItemAvailabilityStatus }) {
  const meta = AVAILABILITY_META[status] ?? AVAILABILITY_META.AVAILABLE;
  return <Badge variant={meta.variant}>{meta.label}</Badge>;
}

export function AvailabilityToggle({
  value,
  disabled,
  onChange,
}: {
  value: ItemAvailabilityStatus;
  disabled?: boolean;
  onChange: (nextStatus: ItemAvailabilityStatus) => void;
}) {
  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as ItemAvailabilityStatus)}
      aria-label="Change item availability"
      className="h-8 rounded-lg border border-[#E5E7EB] bg-white px-2 text-xs font-medium text-[#111827] focus:border-[#2563EB] focus:outline-none"
    >
      <option value="AVAILABLE">Available</option>
      <option value="SOLD_OUT">Sold Out</option>
      <option value="TEMPORARILY_UNAVAILABLE">Temp Unavailable</option>
    </select>
  );
}

export function PreparationTimeBadge({ minutes }: { minutes: number }) {
  return (
    <Badge variant="neutral">
      <Clock className="h-3 w-3 text-[#2563EB]" />
      {minutes} min
    </Badge>
  );
}
