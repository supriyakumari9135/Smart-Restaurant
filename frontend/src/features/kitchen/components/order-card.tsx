import { CheckCircle2, Clock, Flame, Utensils } from 'lucide-react';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { KitchenOrderPreview } from '@/types/domain';

interface OrderCardProps {
  order: KitchenOrderPreview;
  onAdvanceStatus?: (orderId: string, nextStatus: KitchenOrderPreview['status']) => void;
  className?: string;
}

const COLUMN_TOP_BAR: Record<KitchenOrderPreview['status'], string> = {
  new: 'bg-[#2563EB]',
  preparing: 'bg-[#F97316]',
  ready: 'bg-[#10B981]',
};

export function OrderCard({ order, onAdvanceStatus, className }: OrderCardProps) {
  const isTimerHot = order.elapsedMinutes >= 15;

  return (
    <Card className={cn('overflow-hidden border-[#E5E7EB] bg-white shadow-sm', className)}>
      <div className={cn('h-1.5 w-full', COLUMN_TOP_BAR[order.status])} />

      <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3 pt-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-bold tracking-tight text-[#111827]">
              {order.orderNumber}
            </span>
            <Badge variant="purple" className="font-bold">
              {order.tableNumber}
            </Badge>
          </div>
          <p className="text-xs font-medium text-[#64748B]">Server: {order.waiterName}</p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold',
              isTimerHot
                ? 'bg-red-50 text-[#EF4444]'
                : order.elapsedMinutes >= 10
                  ? 'bg-yellow-50 text-amber-700'
                  : 'bg-blue-50 text-[#2563EB]'
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            {order.elapsedMinutes}m
          </span>
          {order.priority === 'urgent' && <Badge variant="red">Rush</Badge>}
        </div>
      </CardHeader>

      <CardContent className="space-y-2.5 pb-4">
        <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]/70">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-[#111827]">
                  <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-md bg-white text-xs font-bold text-[#2563EB] ring-1 ring-[#E5E7EB]">
                    {item.quantity}x
                  </span>
                  {item.name}
                </p>
                {item.notes && (
                  <p className="pl-8 text-xs font-medium text-[#F97316]">Note: {item.notes}</p>
                )}
              </div>
              <span
                className={cn(
                  'mt-1 h-2.5 w-2.5 shrink-0 rounded-full',
                  item.dietary === 'non-veg' ? 'bg-[#EF4444]' : 'bg-[#10B981]'
                )}
                title={item.dietary}
              />
            </div>
          ))}
        </div>
      </CardContent>

      <CardFooter className="flex items-center justify-between gap-2 border-t border-[#F1F5F9] bg-[#F8FAFC]/50 px-5 py-3">
        <StatusBadge status={order.status} />

        {order.status === 'new' && (
          <Button
            type="button"
            size="sm"
            onClick={() => onAdvanceStatus?.(order.id, 'preparing')}
            className="h-9 bg-[#2563EB] px-4 font-bold hover:bg-[#1D4ED8]"
          >
            <Flame className="h-4 w-4" />
            Start Preparing
          </Button>
        )}

        {order.status === 'preparing' && (
          <Button
            type="button"
            size="sm"
            variant="orange"
            onClick={() => onAdvanceStatus?.(order.id, 'ready')}
            className="h-9 px-4 font-bold"
          >
            <CheckCircle2 className="h-4 w-4" />
            Mark Ready
          </Button>
        )}

        {order.status === 'ready' && (
          <Button
            type="button"
            size="sm"
            variant="emerald"
            onClick={() => onAdvanceStatus?.(order.id, 'ready')}
            className="h-9 px-4 font-bold"
          >
            <Utensils className="h-4 w-4" />
            Ready to Serve
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
