import type { LucideIcon } from 'lucide-react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { ACCENT_STYLES, AccentTone } from '@/constants/theme';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string;
  change?: string;
  trend?: 'up' | 'down' | 'neutral';
  subtitle?: string;
  icon: LucideIcon;
  accent?: AccentTone;
  className?: string;
}

export function StatCard({
  title,
  value,
  change,
  trend = 'up',
  subtitle,
  icon: Icon,
  accent = 'blue',
  className,
}: StatCardProps) {
  const palette = ACCENT_STYLES[accent];

  return (
    <Card className={cn('card-surface-hover overflow-hidden border-[#E5E7EB]/80 bg-white', className)}>
      <div className={cn('h-1.5 w-full', palette.bar)} />
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              {title}
            </p>
            <p className="text-2xl font-extrabold tracking-tight text-[#111827] sm:text-[28px]">
              {value}
            </p>
          </div>
          <div
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-2xs',
              palette.iconBg,
              palette.iconText
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>

        {(change || subtitle) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            {change && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold',
                  trend === 'up' && 'bg-emerald-50 text-[#10B981]',
                  trend === 'down' && 'bg-red-50 text-[#EF4444]',
                  trend === 'neutral' && 'bg-[#F8FAFC] text-[#64748B]'
                )}
              >
                {trend === 'up' && <TrendingUp className="h-3 w-3" />}
                {trend === 'down' && <TrendingDown className="h-3 w-3" />}
                {change}
              </span>
            )}
            {subtitle && <span className="text-[#64748B]">{subtitle}</span>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
