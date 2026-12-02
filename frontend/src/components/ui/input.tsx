import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function Input({ className, type, hasError, ...props }: InputProps) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-11 w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-[#111827] placeholder:text-[#94A3B8] transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/20 focus-visible:border-[#2563EB]',
        'disabled:cursor-not-allowed disabled:bg-[#F8FAFC] disabled:opacity-60',
        hasError
          ? 'border-[#EF4444] focus-visible:border-[#EF4444] focus-visible:ring-[#EF4444]/20'
          : 'border-[#E5E7EB]',
        className
      )}
      {...props}
    />
  );
}
