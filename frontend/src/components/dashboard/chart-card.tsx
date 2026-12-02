'use client';

import * as React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface ChartPoint {
  label: string;
  value: number;
  secondaryValue?: number;
}

interface ChartCardProps {
  title: string;
  description?: string;
  data: ChartPoint[];
  valuePrefix?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  action?: React.ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  description,
  data,
  valuePrefix = '$',
  primaryLabel = 'Revenue',
  secondaryLabel = 'Target',
  action,
  className,
}: ChartCardProps) {
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);

  const maxValue = Math.max(
    1,
    ...data.map((point) => Math.max(point.value, point.secondaryValue ?? 0))
  );

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-0.5">{description}</CardDescription>}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3 text-xs font-medium text-[#64748B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              {primaryLabel}
            </span>
            {data.some((d) => d.secondaryValue !== undefined) && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8B5CF6]/40" />
                {secondaryLabel}
              </span>
            )}
          </div>
          {action}
        </div>
      </CardHeader>

      <CardContent>
        <div className="relative pt-6">
          {/* Horizontal gridlines */}
          <div className="pointer-events-none absolute inset-x-0 bottom-8 top-6 flex flex-col justify-between">
            {[1, 0.75, 0.5, 0.25, 0].map((tick) => (
              <div key={tick} className="flex items-center gap-2">
                <span className="w-11 text-right text-[11px] font-medium text-[#94A3B8]">
                  {valuePrefix}
                  {Math.round(maxValue * tick)}
                </span>
                <div className="h-px flex-1 border-b border-dashed border-[#E5E7EB]" />
              </div>
            ))}
          </div>

          {/* Bars */}
          <div className="relative z-10 ml-13 flex h-56 items-end justify-between gap-2 sm:gap-4">
            {data.map((point, index) => {
              const primaryHeight = Math.max(8, Math.round((point.value / maxValue) * 100));
              const secondaryHeight =
                point.secondaryValue !== undefined
                  ? Math.max(6, Math.round((point.secondaryValue / maxValue) * 100))
                  : null;
              const isHovered = hoveredIndex === index;

              return (
                <div
                  key={point.label}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className="group relative flex h-full flex-1 flex-col items-center justify-end gap-2"
                >
                  {isHovered && (
                    <div className="absolute -top-7 z-20 whitespace-nowrap rounded-lg bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-white shadow-md">
                      {point.label}: {valuePrefix}
                      {point.value.toLocaleString()}
                    </div>
                  )}

                  <div className="flex h-full w-full max-w-[44px] items-end justify-center gap-1 pb-1">
                    {secondaryHeight !== null && (
                      <div
                        style={{ height: `${secondaryHeight}%` }}
                        className="w-2.5 rounded-t-md bg-[#8B5CF6]/25 transition-all duration-200 group-hover:bg-[#8B5CF6]/45 sm:w-3"
                      />
                    )}
                    <div
                      style={{ height: `${primaryHeight}%` }}
                      className={cn(
                        'w-4 rounded-t-lg transition-all duration-200 sm:w-5',
                        isHovered ? 'bg-[#3B82F6] shadow-sm' : 'bg-[#2563EB]'
                      )}
                    />
                  </div>

                  <span className="text-xs font-medium text-[#64748B]">{point.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
