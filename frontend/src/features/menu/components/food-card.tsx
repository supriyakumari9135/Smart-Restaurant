import { Clock, Minus, Plus, Star } from 'lucide-react';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';
import { DietaryType, MenuItemPreview } from '@/types/domain';

interface FoodCardProps {
  item: MenuItemPreview;
  quantity?: number;
  onAdd?: (item: MenuItemPreview) => void;
  onDecrement?: (itemId: string) => void;
  className?: string;
}

const DIETARY_META: Record<DietaryType, { label: string; border: string; dot: string; text: string }> = {
  veg: {
    label: 'Veg',
    border: 'border-[#10B981]',
    dot: 'bg-[#10B981]',
    text: 'text-[#10B981]',
  },
  vegan: {
    label: 'Vegan',
    border: 'border-[#10B981]',
    dot: 'bg-[#10B981]',
    text: 'text-[#10B981]',
  },
  'non-veg': {
    label: 'Non-Veg',
    border: 'border-[#EF4444]',
    dot: 'bg-[#EF4444]',
    text: 'text-[#EF4444]',
  },
};

export function FoodCard({
  item,
  quantity = 0,
  onAdd,
  onDecrement,
  className,
}: FoodCardProps) {
  const dietary = DIETARY_META[item.dietary];

  return (
    <Card className={cn('card-surface-hover flex flex-col overflow-hidden p-3.5 sm:p-4', className)}>
      <div className="relative mb-3.5 aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#F1F5F9] bg-[#F8FAFC]">
        <Image
          src={item.image}
          alt={item.name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-300 hover:scale-105"
        />
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E7EB] bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-[#111827] shadow-xs"
            title={dietary.label}
          >
            <span
              className={cn(
                'flex h-3 w-3 items-center justify-center rounded-[3px] border',
                dietary.border
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', dietary.dot)} />
            </span>
            {dietary.label}
          </span>
        </div>

        {item.popular && (
          <Badge variant="orange" className="absolute right-2.5 top-2.5 bg-white/95 shadow-xs">
            Popular
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
            <span className="font-medium text-[#8B5CF6]">{item.category}</span>
            <span className="inline-flex items-center gap-1 font-medium text-[#111827]">
              <Star className="h-3.5 w-3.5 fill-[#FACC15] text-[#FACC15]" />
              {item.rating.toFixed(1)}
              <span className="text-[#94A3B8]">({item.reviewCount})</span>
            </span>
          </div>

          <h3 className="mt-1 text-base font-bold text-[#111827]">{item.name}</h3>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#64748B]">
            {item.description}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] pt-3">
          <div>
            <p className="text-base font-bold text-[#111827]">{formatCurrency(item.price)}</p>
            <p className="flex items-center gap-1 text-[11px] text-[#64748B]">
              <Clock className="h-3 w-3 text-[#3B82F6]" />
              {item.prepTimeMinutes} mins
            </p>
          </div>

          {quantity > 0 ? (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#8B5CF6]/30 bg-purple-50 p-1">
              <button
                type="button"
                onClick={() => onDecrement?.(item.id)}
                aria-label={`Remove one ${item.name}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#111827] shadow-xs transition-colors hover:bg-[#F8FAFC]"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[1.5rem] text-center text-sm font-bold text-[#8B5CF6]">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => onAdd?.(item)}
                aria-label={`Add one more ${item.name}`}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8B5CF6] text-white shadow-xs transition-colors hover:bg-[#7C3AED]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Button
              type="button"
              variant="purple"
              size="sm"
              onClick={() => onAdd?.(item)}
              className="h-9 rounded-xl px-4"
            >
              <Plus className="h-4 w-4" />
              Add
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
