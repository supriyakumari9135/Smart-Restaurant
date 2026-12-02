import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LoadingStateProps {
  label?: string;
  variant?: 'spinner' | 'skeleton';
  rows?: number;
  className?: string;
}

export function LoadingState({
  label = 'Loading data...',
  variant = 'spinner',
  rows = 3,
  className,
}: LoadingStateProps) {
  if (variant === 'skeleton') {
    return (
      <div className={cn('space-y-3', className)} aria-busy="true" aria-label={label}>
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="h-14 w-full animate-pulse rounded-xl border border-[#E5E7EB] bg-[#F8FAFC]"
          />
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-[#E5E7EB] bg-white px-6 py-12 text-center',
        className
      )}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="h-7 w-7 animate-spin text-[#2563EB]" />
      <p className="mt-3 text-sm font-medium text-[#64748B]">{label}</p>
    </div>
  );
}
