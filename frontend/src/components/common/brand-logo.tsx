import Link from 'next/link';
import { UtensilsCrossed } from 'lucide-react';
import { APP_ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
  subtitle?: string;
  className?: string;
}

export function BrandLogo({
  href = APP_ROUTES.HOME,
  compact = false,
  subtitle,
  className,
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      className={cn('inline-flex items-center gap-2.5 group focus:outline-none', className)}
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2563EB] text-white shadow-sm transition-transform duration-150 group-hover:scale-105">
        <UtensilsCrossed className="h-4 w-4" />
        <span
          className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-[#F97316]"
          aria-hidden="true"
        />
      </span>
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-bold tracking-tight text-[#111827]">
            Smart Restaurant <span className="text-[#2563EB]">OS</span>
          </span>
          {subtitle && (
            <span className="text-[11px] font-medium text-[#64748B]">{subtitle}</span>
          )}
        </span>
      )}
    </Link>
  );
}
