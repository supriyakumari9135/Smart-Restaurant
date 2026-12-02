import { Bell, ClipboardList, Utensils } from 'lucide-react';
import * as React from 'react';
import { BrandLogo } from '@/components/common/brand-logo';
import { Badge } from '@/components/ui/badge';

interface WaiterLayoutProps {
  children: React.ReactNode;
}

/**
 * Reusable mobile-first layout shell for the Waiter & Floor Staff Panel (Phase 2+).
 */
export function WaiterLayout({ children }: WaiterLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#111827]">
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E5E7EB] bg-white px-4">
        <BrandLogo subtitle="Waiter Panel" />
        <Badge variant="orange">Floor Shift</Badge>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 p-4 pb-20">{children}</main>

      <nav
        aria-label="Waiter Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-[#E5E7EB] bg-white px-4"
      >
        <span className="flex flex-col items-center gap-1 text-xs font-semibold text-[#2563EB]">
          <Utensils className="h-4 w-4" />
          Tables
        </span>
        <span className="flex flex-col items-center gap-1 text-xs font-medium text-[#64748B]">
          <ClipboardList className="h-4 w-4" />
          Tasks
        </span>
        <span className="flex flex-col items-center gap-1 text-xs font-medium text-[#64748B]">
          <Bell className="h-4 w-4" />
          Alerts
        </span>
      </nav>
    </div>
  );
}
