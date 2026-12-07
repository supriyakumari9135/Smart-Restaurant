import Image from 'next/image';
import Link from 'next/link';
import { APP_ROUTES } from '@/constants/routes';
import { cn } from '@/lib/utils';

interface BrandLogoProps {
  href?: string;
  compact?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  theme?: 'light' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { height: string; sub: string; compactBox: string }> = {
  sm: {
    height: 'h-7 w-auto',
    sub: 'text-[10px]',
    compactBox: 'h-8 w-8',
  },
  md: {
    height: 'h-9 w-auto',
    sub: 'text-[11px]',
    compactBox: 'h-10 w-10',
  },
  lg: {
    height: 'h-11 w-auto',
    sub: 'text-xs',
    compactBox: 'h-11 w-11',
  },
};

export function BrandLogo({
  href = APP_ROUTES.HOME,
  compact = false,
  subtitle,
  size = 'md',
  theme = 'light',
  className,
}: BrandLogoProps) {
  const s = SIZE_CLASSES[size];

  return (
    <Link
      href={href}
      className={cn('group inline-flex flex-col justify-center focus:outline-none', className)}
    >
      {compact ? (
        <span
          className={cn(
            'relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-1 shadow-2xs transition-transform duration-200 group-hover:scale-105',
            s.compactBox
          )}
        >
          <Image
            src="/logo.png"
            alt="Restroonly"
            width={64}
            height={22}
            priority
            className="h-full w-full object-contain"
          />
        </span>
      ) : (
        <span className="flex flex-col items-start gap-0.5 leading-tight">
          <span
            className={cn(
              'inline-flex items-center',
              theme === 'dark' && 'rounded-xl bg-white px-2.5 py-1 shadow-xs'
            )}
          >
            <Image
              src="/logo.png"
              alt="Restroonly"
              width={180}
              height={60}
              priority
              className={cn('object-contain transition-opacity duration-200 group-hover:opacity-90', s.height)}
            />
          </span>
          {subtitle && (
            <span
              className={cn(
                'font-medium',
                s.sub,
                theme === 'dark' ? 'text-slate-400' : 'text-[#64748B]'
              )}
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </Link>
  );
}
