import { ArrowLeft, MapPin, Sparkles, Wifi } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { APP_ROUTES } from '@/constants/routes';

interface CustomerLayoutProps {
  children: React.ReactNode;
  restaurantName?: string;
  tableLabel?: string;
}

export function CustomerLayout({
  children,
  restaurantName = 'Saffron & Oak Kitchen',
  tableLabel = 'Table T-04',
}: CustomerLayoutProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#111827]">
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={APP_ROUTES.HOME}
              aria-label="Back to Smart Restaurant OS Home"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#111827]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-bold text-[#111827] sm:text-base">
                  {restaurantName}
                </span>
                <Badge variant="green" className="hidden sm:inline-flex">
                  Open Now
                </Badge>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-[#64748B]">
                <MapPin className="h-3 w-3 text-[#EC4899]" />
                <span>Dine-In QR Menu</span>
                <span aria-hidden="true">•</span>
                <span className="font-semibold text-[#2563EB]">{tableLabel}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-xl bg-purple-50 px-3 py-1.5 text-xs font-semibold text-[#8B5CF6] sm:inline-flex">
              <Wifi className="h-3.5 w-3.5" />
              Guest Wi-Fi Ready
            </div>
            <Badge variant="orange" className="py-1 px-2.5">
              <Sparkles className="h-3 w-3" />
              {tableLabel}
            </Badge>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7">{children}</main>
    </div>
  );
}
