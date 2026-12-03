import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316]/35 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.98]',
  {
    variants: {
      variant: {
        default:
          'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.4)] hover:from-[#1D4ED8] hover:to-[#1E40AF]',
        orange:
          'bg-gradient-to-r from-[#FF7A18] to-[#EA580C] text-white shadow-[0_8px_20px_-5px_rgba(249,115,22,0.48)] hover:from-[#EA580C] hover:to-[#C2410C]',
        purple:
          'bg-gradient-to-r from-[#8B5CF6] to-[#7C3AED] text-white shadow-[0_6px_16px_-4px_rgba(139,92,246,0.4)] hover:from-[#7C3AED] hover:to-[#6D28D9]',
        emerald:
          'bg-gradient-to-r from-[#10B981] to-[#059669] text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.4)] hover:from-[#059669] hover:to-[#047857]',
        pink: 'bg-gradient-to-r from-[#EC4899] to-[#DB2777] text-white shadow-[0_6px_16px_-4px_rgba(236,72,153,0.4)] hover:from-[#DB2777] hover:to-[#BE185D]',
        destructive:
          'bg-gradient-to-r from-[#EF4444] to-[#DC2626] text-white shadow-sm hover:from-[#DC2626] hover:to-[#B91C1C]',
        outline:
          'border border-[#E5E7EB] bg-white text-[#111827] shadow-2xs hover:bg-[#F8FAFC] hover:border-[#D1D5DB]',
        secondary:
          'bg-[#F8FAFC] text-[#111827] border border-[#E5E7EB] hover:bg-[#F1F5F9]',
        ghost: 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#111827]',
        link: 'text-[#F97316] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-lg px-3.5 text-xs',
        lg: 'h-12 rounded-xl px-6 text-[15px]',
        pill: 'h-11 rounded-full px-6 text-sm',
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
