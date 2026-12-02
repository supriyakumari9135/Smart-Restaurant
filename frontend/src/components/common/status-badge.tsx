import { Badge, type BadgeProps } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusKind =
  | 'available'
  | 'occupied'
  | 'reserved'
  | 'cleaning'
  | 'new'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'cancelled'
  | 'connected'
  | 'pending';

const STATUS_CONFIG: Record<
  StatusKind,
  { label: string; variant: NonNullable<BadgeProps['variant']>; dotColor: string }
> = {
  available: { label: 'Available', variant: 'green', dotColor: 'bg-[#10B981]' },
  occupied: { label: 'Occupied', variant: 'orange', dotColor: 'bg-[#F97316]' },
  reserved: { label: 'Reserved', variant: 'purple', dotColor: 'bg-[#8B5CF6]' },
  cleaning: { label: 'Cleaning', variant: 'yellow', dotColor: 'bg-[#FACC15]' },
  new: { label: 'New', variant: 'default', dotColor: 'bg-[#2563EB]' },
  preparing: { label: 'Preparing', variant: 'orange', dotColor: 'bg-[#F97316]' },
  ready: { label: 'Ready', variant: 'green', dotColor: 'bg-[#10B981]' },
  served: { label: 'Served', variant: 'purple', dotColor: 'bg-[#8B5CF6]' },
  cancelled: { label: 'Cancelled', variant: 'red', dotColor: 'bg-[#EF4444]' },
  connected: { label: 'Online', variant: 'green', dotColor: 'bg-[#10B981]' },
  pending: { label: 'Pending', variant: 'yellow', dotColor: 'bg-[#FACC15]' },
};

interface StatusBadgeProps {
  status: StatusKind;
  label?: string;
  showDot?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  showDot = true,
  className,
}: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];

  return (
    <Badge variant={config.variant} className={cn(className)}>
      {showDot && (
        <span
          className={cn('h-1.5 w-1.5 rounded-full', config.dotColor)}
          aria-hidden="true"
        />
      )}
      {label ?? config.label}
    </Badge>
  );
}
