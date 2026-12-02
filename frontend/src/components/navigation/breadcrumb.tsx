import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { BreadcrumbItem } from '@/types/navigation';

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  if (items.length === 0) {
    return null;
  }

  return (
    <nav aria-label="Breadcrumb" className={cn('flex items-center text-xs sm:text-sm', className)}>
      <ol className="flex flex-wrap items-center gap-1.5 text-[#64748B]">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
              {index > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" />}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="font-medium text-[#64748B] transition-colors hover:text-[#2563EB]"
                >
                  {item.label}
                </Link>
              ) : (
                <span className={cn(isLast ? 'font-semibold text-[#111827]' : 'font-medium')}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
