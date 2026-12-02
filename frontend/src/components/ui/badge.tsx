import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-blue-50 text-[#2563EB] border border-blue-200/70',
        purple: 'bg-purple-50 text-[#8B5CF6] border border-purple-200/70',
        pink: 'bg-pink-50 text-[#EC4899] border border-pink-200/70',
        orange: 'bg-orange-50 text-[#F97316] border border-orange-200/70',
        yellow: 'bg-yellow-50 text-amber-700 border border-yellow-200',
        green: 'bg-emerald-50 text-[#10B981] border border-emerald-200/70',
        red: 'bg-red-50 text-[#EF4444] border border-red-200/70',
        neutral: 'bg-[#F8FAFC] text-[#64748B] border border-[#E5E7EB]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { badgeVariants };
