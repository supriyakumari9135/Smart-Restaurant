import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.99]',
  {
    variants: {
      variant: {
        default: 'bg-[#2563EB] text-white shadow-sm hover:bg-[#1D4ED8]',
        purple: 'bg-[#8B5CF6] text-white shadow-sm hover:bg-[#7C3AED]',
        emerald: 'bg-[#10B981] text-white shadow-sm hover:bg-[#059669]',
        orange: 'bg-[#F97316] text-white shadow-sm hover:bg-[#EA580C]',
        destructive: 'bg-[#EF4444] text-white shadow-sm hover:bg-[#DC2626]',
        outline:
          'border border-[#E5E7EB] bg-white text-[#111827] hover:bg-[#F8FAFC] hover:border-[#D1D5DB]',
        secondary: 'bg-[#F8FAFC] text-[#111827] border border-[#E5E7EB] hover:bg-[#F1F5F9]',
        ghost: 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]',
        link: 'text-[#2563EB] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-lg px-3 text-xs',
        lg: 'h-12 rounded-xl px-6 text-base',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />
  );
}

export { buttonVariants };
