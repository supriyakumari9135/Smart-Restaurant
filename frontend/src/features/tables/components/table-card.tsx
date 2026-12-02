import { Clock, QrCode, Users } from 'lucide-react';
import { StatusBadge } from '@/components/common/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';
import { TablePreview, TableStatus } from '@/types/domain';

interface TableCardProps {
  table: TablePreview;
  onSelect?: (table: TablePreview) => void;
  className?: string;
}

const STATUS_BORDER: Record<TableStatus, string> = {
  available: 'border-t-4 border-t-[#10B981]',
  occupied: 'border-t-4 border-t-[#F97316]',
  reserved: 'border-t-4 border-t-[#8B5CF6]',
  cleaning: 'border-t-4 border-t-[#FACC15]',
};

const TABLE_ICON_BG: Record<TableStatus, string> = {
  available: 'bg-emerald-50 text-[#10B981]',
  occupied: 'bg-orange-50 text-[#F97316]',
  reserved: 'bg-purple-50 text-[#8B5CF6]',
  cleaning: 'bg-yellow-50 text-amber-700',
};

export function TableCard({ table, onSelect, className }: TableCardProps) {
  return (
    <Card
      onClick={onSelect ? () => onSelect(table) : undefined}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={
        onSelect
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onSelect(table);
              }
            }
          : undefined
      }
      className={cn(
        'card-surface-hover overflow-hidden text-left',
        STATUS_BORDER[table.status],
        onSelect && 'cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30',
        className
      )}
    >
      <CardContent className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex h-11 w-11 items-center justify-center rounded-xl text-sm font-bold',
                TABLE_ICON_BG[table.status]
              )}
            >
              {table.tableNumber}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#111827]">Table {table.tableNumber}</h3>
              <p className="text-xs text-[#64748B]">{table.zone}</p>
            </div>
          </div>

          <StatusBadge status={table.status} />
        </div>

        <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[#F8FAFC] p-3 text-xs">
          <div className="flex items-center gap-1.5 text-[#64748B]">
            <Users className="h-3.5 w-3.5 text-[#2563EB]" />
            <span className="font-semibold text-[#111827]">{table.capacity} Seats</span>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <QrCode className="h-3.5 w-3.5 text-[#8B5CF6]" />
            <span className="font-semibold text-[#8B5CF6]">
              {table.qrReady ? 'QR Active' : 'Pending'}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs">
          {table.status === 'occupied' && table.currentOrderTotal !== undefined ? (
            <>
              <span className="inline-flex items-center gap-1 font-medium text-[#64748B]">
                <Clock className="h-3.5 w-3.5 text-[#F97316]" />
                {table.occupiedMinutes}m seated
              </span>
              <span className="font-bold text-[#111827]">
                {formatCurrency(table.currentOrderTotal)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[#64748B]">ID: {table.qrCodeId}</span>
              <Badge variant="neutral" className="text-[11px]">
                View QR
              </Badge>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
