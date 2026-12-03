import Link from 'next/link';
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
      className={cn('group inline-flex items-center gap-2.5 focus:outline-none', className)}
    >
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FB923C] via-[#F97316] to-[#EA580C] text-white shadow-[0_6px_16px_-4px_rgba(249,115,22,0.45)] transition-transform duration-200 group-hover:scale-105">
        {/* Crisp Serving Cloche Icon */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 4a1.5 1.5 0 0 1 1.5 1.5V6a7 7 0 0 1 6.5 7H4a7 7 0 0 1 6.5-7v-.5A1.5 1.5 0 0 1 12 4Z" />
          <path d="M2 16.5h20" />
          <path d="M6 19.5h12" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-tight">
          <span className="text-[15px] font-extrabold tracking-tight text-[#111827]">
            Smart Restaurant <span className="text-[#F97316]">OS</span>
          </span>
          {subtitle && (
            <span className="text-[11px] font-medium text-[#64748B]">{subtitle}</span>
          )}
        </span>
      )}
    </Link>
  );
}
